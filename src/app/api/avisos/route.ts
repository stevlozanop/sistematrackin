import { NextResponse } from "next/server";
import { queryList, tx } from "@/lib/db";
import { EVERYONE, getScope, guard } from "@/lib/guard";
import { isSite, type Site } from "@/lib/hsp";
import { consortiumScope, dealerScope } from "@/lib/clients";
import { isSuper } from "@/lib/workflow";
import { notifyRouteNote, pushLater } from "@/lib/push";
import { MAX_DELAY_DAYS, etaAfter, isRouteNoteKind, routeNoteLabel, type RouteNote } from "@/lib/route-notes";

/**
 * Avisos de ruta (tránsito): el conductor informa por qué se demora su camión (falla mecánica, llanta pinchada,
 * huaico…) y cuántos días estima. Lo ven al instante la empresa de transporte, el consorcio y el cliente de cada guía.
 *
 * GET  ?site=PCL&driver=…   -> avisos activos que ve esa cuenta (los de viajes con algo por entregar, de los últimos 15 días)
 *                             el dealer solo los de sus tiendas, el consorcio los de sus tiendas, el encargado los de su transporte
 * POST { site, driver, kind, note?, delayDays }  -> el conductor (etapa de entrega) o la empresa deja el aviso en sus viajes en tránsito
 */

type Who = { id: number; role: string };
async function canReport(s: Who, site: Site) {
  if (isSuper(s.role as never)) return { ok: s.role === "admin", carrier: null as string | null };
  if (s.role !== "operator") return { ok: false, carrier: null };
  const sc = await getScope(s.id);
  return { ok: sc.stages.some((st) => st.site === site && st.field === "d_entrega"), carrier: sc.carrier };
}
const clean = (v: unknown, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

/** Filtro de las unidades que ve cada cuenta (sobre v_units con alias v) */
async function unitScope(s: Who) {
  if (s.role === "dealer") {
    const sc = await dealerScope(s.id);
    return sc ? { sql: ` AND v.${sc.sql}`, args: sc.args } : null;
  }
  const cs = await consortiumScope(s);
  if (cs) return { sql: ` AND v.${cs.sql}`, args: cs.args };
  if (s.role === "operator") {
    const { carrier } = await getScope(s.id);
    if (carrier) return { sql: " AND v.carrier = ?", args: [carrier] };
  }
  return { sql: "", args: [] as unknown[] };
}

export async function GET(req: Request) {
  const { s, err } = await guard(EVERYONE);
  if (err) return err;
  if (s.role === "dev") return NextResponse.json({ notes: [] });
  const p = new URL(req.url).searchParams;
  const site = p.get("site"), driver = p.get("driver")?.trim();
  const scope = await unitScope(s);
  if (!scope) return NextResponse.json({ notes: [] });
  const where = ["n.created_at >= LOCALTIMESTAMP(0) - INTERVAL 15 DAY"];
  const args: unknown[] = [...scope.args];
  if (isSite(site)) { where.push("d.site = ?"); args.push(site); }
  // El conductor puede estar en el viaje o en sus unidades (como en la pantalla de entrega)
  if (driver) { where.push("(d.driver ILIKE ? OR EXISTS (SELECT 1 FROM units x WHERE x.dispatch_id = d.id AND x.driver ILIKE ?))"); args.push(`%${driver}%`, `%${driver}%`); }
  const rows = await queryList<Omit<RouteNote, "eta">>(
    `SELECT n.id, d.id trip, d.site, n.kind, n.note, n.delay_days, n.created_at, d.driver, d.plate, u.name author,
       t.dealers, t.districts, t.pending, t.est
     FROM route_notes n
     JOIN dispatches d ON d.id = n.dispatch_id
     LEFT JOIN users u ON u.id = n.created_by
     JOIN LATERAL (
       SELECT string_agg(DISTINCT v.dealer::text, ', ') dealers, string_agg(DISTINCT v.district::text, ', ') districts,
         SUM(v.d_entrega IS NULL) pending, MAX(v.est_date) est
       FROM v_units v WHERE v.dispatch_id = d.id${scope.sql}
     ) t ON t.pending > 0
     WHERE ${where.join(" AND ")}
     ORDER BY n.created_at DESC LIMIT 60`, args);
  const notes: RouteNote[] = rows.map((r) => ({
    ...r, delay_days: Number(r.delay_days), pending: Number(r.pending), created_at: String(r.created_at),
    est: r.est ? String(r.est).slice(0, 10) : null, eta: etaAfter(r.est ? String(r.est) : null, String(r.created_at), Number(r.delay_days)),
  }));
  const report = isSite(site) ? (await canReport(s, site)).ok : false;
  return NextResponse.json({ notes, canReport: report });
}

export async function POST(req: Request) {
  const { s, err } = await guard(["admin", "operator"]);
  if (err) return err;
  const b = await req.json().catch(() => ({}));
  const site = b.site;
  if (!isSite(site)) return NextResponse.json({ error: "Módulo inválido" }, { status: 400 });
  const perm = await canReport(s, site);
  if (!perm.ok) return NextResponse.json({ error: "Solo el conductor (etapa de entrega) o la empresa pueden informar avisos de ruta" }, { status: 403 });
  const driver = clean(b.driver, 80);
  if (!driver) return NextResponse.json({ error: "Escribe el nombre del conductor" }, { status: 400 });
  if (!isRouteNoteKind(b.kind)) return NextResponse.json({ error: "Elige qué pasó" }, { status: 400 });
  const note = clean(b.note, 400) || null;
  if (b.kind === "otro" && !note) return NextResponse.json({ error: "Cuenta brevemente qué pasó" }, { status: 400 });
  const delay = Math.round(Number(b.delayDays));
  if (!Number.isFinite(delay) || delay < 0 || delay > MAX_DELAY_DAYS) return NextResponse.json({ error: `Los días de demora van de 0 a ${MAX_DELAY_DAYS}` }, { status: 400 });

  // Viajes de ese conductor que aún llevan carga sin entregar
  const trips = await queryList<{ id: number; est: string | null; driver: string }>(
    `SELECT d.id, MAX(v.est_date) est, d.driver FROM dispatches d JOIN v_units v ON v.dispatch_id = d.id
     WHERE d.site = ? AND (d.driver ILIKE ? OR v.driver ILIKE ?) AND v.d_entrega IS NULL${perm.carrier ? " AND v.carrier = ?" : ""}
     GROUP BY d.id, d.driver`, [site, `%${driver}%`, `%${driver}%`, ...(perm.carrier ? [perm.carrier] : [])]);
  if (!trips.length) return NextResponse.json({ error: `«${driver}» no tiene carga en tránsito en este momento` }, { status: 404 });

  const now = new Date().toISOString().slice(0, 10);
  await tx(async (c) => {
    for (const t of trips) {
      await c.query("INSERT INTO route_notes(dispatch_id, kind, note, delay_days, created_by) VALUES (?, ?, ?, ?, ?)", [t.id, b.kind, note, delay, s.id]);
    }
  });
  const latest = trips.map((t) => (t.est ? String(t.est).slice(0, 10) : null)).filter(Boolean).sort().pop() ?? null;
  const eta = etaAfter(latest, now, delay);
  pushLater(() => notifyRouteNote(trips.map((t) => t.id), { kind: routeNoteLabel(b.kind), driver: trips[0].driver, note, delayDays: delay, eta }));
  return NextResponse.json({ ok: true, trips: trips.length, eta });
}
