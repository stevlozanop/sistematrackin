import { NextResponse } from "next/server";
import { query, queryList } from "@/lib/db";
import { guard, SUPER } from "@/lib/guard";
import { consortiumAnd } from "@/lib/clients";
import { SITES, SITE_INFO, type DateField, type Site } from "@/lib/hsp";

/**
 * Seguimiento en vivo (empresa y consorcio): encargados, su bandeja de pendientes, lo que registraron hoy
 * y la actividad reciente. La pantalla lo consulta cada pocos segundos.
 * Actividad: cada registro se agrupa (misma persona, etapa, fecha y minuto = una sola línea con sus unidades),
 * más los avisos de los choferes en ruta y las confirmaciones de los clientes (✓✓).
 * ?user=ID → solo la actividad de esa persona.
 */
export async function GET(req: Request) {
  const { s, err } = await guard([...SUPER, "viewer"]);
  if (err) return err;
  const { and: cs, args: ca } = await consortiumAnd(s);
  const { and: cv } = await consortiumAnd(s, "v");
  const p = new URL(req.url).searchParams;
  const after = Number(p.get("after")) || 0;
  const who = Number(p.get("user")) || 0;
  const byUser = (col: string) => (who ? ` AND ${col} = ?` : "");
  const userArg = who ? [who] : [];

  const [groups, users, stages, todayByUser, events, notes, receptions] = await Promise.all([
    query<{ site: Site; next_step: DateField | null; n: number }>(
      `SELECT site, next_step, COUNT(*) n FROM v_units WHERE next_step IS NOT NULL${cs} GROUP BY site, next_step ORDER BY site ASC, next_step ASC`, ca,
    ),
    query<{ id: number; name: string; email: string; role: string; area: string | null; carrier: string | null; last_seen: string | null; online: number }>(
      `SELECT id, name, email, role, area, carrier, DATE_FORMAT(last_seen,'%Y-%m-%d %H:%i:%s') last_seen,
         (last_seen > NOW() - INTERVAL 60 SECOND) online
       FROM users ORDER BY role = 'operator' DESC, name, id`,
    ),
    query<{ user_id: number; site: Site; field: DateField }>("SELECT user_id, site, field FROM user_stages"),
    query<{ user_id: number; n: number; last_at: string }>(
      `SELECT user_id, COUNT(*) n, DATE_FORMAT(MAX(at),'%Y-%m-%d %H:%i:%s') last_at
       FROM unit_events WHERE at >= CURDATE() GROUP BY user_id ORDER BY user_id ASC`,
    ),
    // Los últimos registros, agrupados: un registro de 6 motos de una guía es una sola línea
    queryList<Record<string, unknown>>(
      `WITH last AS (SELECT * FROM unit_events WHERE id > ?${byUser("user_id")} ORDER BY id DESC LIMIT 600)
       SELECT MAX(e.id) id, MAX(DATE_FORMAT(e.at,'%Y-%m-%d %H:%i:%s')) at, e.field, e.old_value, e.new_value, u.site, e.user_id,
         MAX(us.name) user_name, MAX(us.role) user_role, COUNT(*) n, MIN(u.chassis) chassis,
         string_agg(DISTINCT v.guia::text, ', ') guias, (array_agg(e.unit_id))[1:3000] ids
       FROM last e
       JOIN units u ON u.id = e.unit_id
       JOIN v_units v ON v.id = e.unit_id
       LEFT JOIN users us ON us.id = e.user_id
       WHERE true${cv}
       GROUP BY e.user_id, e.field, e.old_value, e.new_value, u.site, DATE_FORMAT(e.at,'%Y-%m-%d %H:%i')
       ORDER BY MAX(e.id) DESC LIMIT 40`,
      [after, ...userArg, ...ca],
    ),
    // Avisos de los choferes en ruta (últimos 3 días)
    queryList<Record<string, unknown>>(
      `SELECT n.id, DATE_FORMAT(n.created_at,'%Y-%m-%d %H:%i:%s') at, n.kind, n.note, n.delay_days, d.site, d.driver, n.created_by user_id, us.name user_name
       FROM route_notes n JOIN dispatches d ON d.id = n.dispatch_id LEFT JOIN users us ON us.id = n.created_by
       WHERE n.created_at >= CURDATE() - INTERVAL 3 DAY${byUser("n.created_by")}
         AND EXISTS (SELECT 1 FROM v_units v WHERE v.dispatch_id = d.id${cv})
       ORDER BY n.id DESC LIMIT 20`,
      [...userArg, ...ca],
    ),
    // Confirmaciones de los clientes (segundo check)
    queryList<Record<string, unknown>>(
      `SELECT r.id, DATE_FORMAT(r.created_at,'%Y-%m-%d %H:%i:%s') at, r.site, r.guia, r.kind, r.note, r.units, r.user_id, us.name user_name
       FROM receptions r LEFT JOIN users us ON us.id = r.user_id
       WHERE r.created_at >= CURDATE() - INTERVAL 3 DAY${byUser("r.user_id")}
         AND EXISTS (SELECT 1 FROM v_units v WHERE v.site = r.site AND v.guia = r.guia${cv})
       ORDER BY r.id DESC LIMIT 20`,
      [...userArg, ...ca],
    ),
  ]);

  // Bandeja por etapa: unidades cuya siguiente etapa es esa
  const pending: Record<string, number> = {};
  for (const site of SITES) for (const { key } of SITE_INFO[site].dates) pending[`${site}|${key}`] = 0;
  for (const g of groups) if (g.next_step) pending[`${g.site}|${g.next_step}`] = Number(g.n);

  const [{ now }] = await query<{ now: string }>("SELECT DATE_FORMAT(NOW(),'%Y-%m-%d %H:%i:%s') now");
  const today = new Map(todayByUser.map((t) => [t.user_id, t]));
  return NextResponse.json({
    now,
    pending,
    users: users.map((u) => ({
      ...u,
      online: !!Number(u.online),
      stages: stages.filter((s) => s.user_id === u.id).map(({ site, field }) => ({ site, field })),
      today: Number(today.get(u.id)?.n ?? 0),
      lastAction: today.get(u.id)?.last_at ?? null,
    })),
    events: events.map((e) => ({ ...e, n: Number(e.n), ids: (e.ids as number[] | null) ?? [] })),
    notes: notes.map((x) => ({ ...x, delay_days: Number(x.delay_days) })),
    receptions: receptions.map((x) => ({ ...x, units: Number(x.units) })),
  });
}
