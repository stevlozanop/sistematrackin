"use client";
import { DATA_EVENT } from "@/components/UploadCenter";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button, toast } from "@heroui/react";
import { Check, PenLine, TriangleAlert, X } from "lucide-react";
import { Card, PageTitle } from "@/components/ui";
import { Sheet } from "@/components/modal/Sheet";
import { DatePicker } from "@/components/modal/DatePicker";
import { Checks } from "@/components/DeliveryHistory";
import { routeNoteLabel } from "@/lib/route-notes";
import { cn } from "@/lib/cn";
import { SITES, SITE_INFO, fmtDate, type DateField, type Site } from "@/lib/hsp";
import { AREAS, ROLE_LABEL, areaOf, stageLabel, type Role } from "@/lib/workflow";

type LiveUser = {
  id: number; name: string; email: string; role: Role; online: boolean; last_seen: string | null; area: string | null; carrier: string | null;
  stages: { site: Site; field: DateField }[]; today: number; lastAction: string | null;
};
/** Un registro agrupado: misma persona, etapa, fecha y minuto (todas sus unidades en una línea) */
type LiveEvent = {
  id: number; at: string; field: string; old_value: string | null; new_value: string | null; site: Site; user_id: number | null;
  user_name: string | null; user_role: Role | null; n: number; chassis: string; guias: string | null; ids: number[];
};
type LiveNote = { id: number; at: string; kind: string; note: string | null; delay_days: number; site: Site; driver: string; user_id: number | null; user_name: string | null };
type LiveReception = { id: number; at: string; site: Site; guia: string; kind: string; note: string | null; units: number; user_id: number | null; user_name: string | null };
type Live = { now: string; pending: Record<string, number>; users: LiveUser[]; events: LiveEvent[]; notes: LiveNote[]; receptions: LiveReception[] };
/** Línea de la actividad: un registro de fechas, un aviso del chofer o una confirmación del cliente */
type Item = { key: string; at: string; fresh: number } & ({ t: "reg"; e: LiveEvent } | { t: "note"; x: LiveNote } | { t: "rec"; x: LiveReception });

const time = (d: string | null) => (d ? d.slice(11, 16) : "—");
/** Campos que no son fechas de etapa, con su nombre para la gente */
const FIELD_LABEL: Record<string, string> = { driver: "chofer", nave: "nave", container: "contenedor", carrier: "transporte", delay_reason: "motivo de demora", observation: "observación", plate: "placa", guia: "guía" };
const val = (field: string, v: string | null) => (v ? (field.startsWith("d_") || field === "entrega_transportista" ? fmtDate(v) : v) : "vacío");

export default function LivePage() {
  const [data, setData] = useState<Live | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const lastId = useRef(0);
  // Persona elegida: la actividad muestra solo lo suyo
  const [sel, setSel] = useState<number | null>(null);
  // La empresa (admin) puede corregir un registro; el consorcio solo mira
  const [canFix, setCanFix] = useState(false);
  const [fix, setFix] = useState<LiveEvent | null>(null);
  useEffect(() => { fetch("/api/me").then((r) => r.json()).then((m) => setCanFix(m?.role === "admin")).catch(() => {}); }, []);

  useEffect(() => {
    let alive = true;
    const tick = () =>
      fetch(`/api/live${sel ? `?user=${sel}` : ""}`).then((r) => (r.ok ? r.json() : null)).then((d: Live | null) => {
        if (!alive || !d) return;
        // Resalta los registros nuevos desde la última consulta
        const news = lastId.current ? d.events.filter((e) => e.id > lastId.current).map((e) => e.id) : [];
        lastId.current = Math.max(lastId.current, ...d.events.map((e) => e.id), 0);
        setFresh(new Set(news));
        setData(d);
      });
    tick();
    const t = setInterval(tick, 5000);
    window.addEventListener(DATA_EVENT, tick);
    return () => { alive = false; clearInterval(t); window.removeEventListener(DATA_EVENT, tick); };
  }, [sel]);

  if (!data) return <div className="p-6 text-sm text-sb-on-surface-variant">Cargando seguimiento…</div>;

  // Encargados ordenados por área (en el orden del recorrido)
  const areaIdx = (u: LiveUser) => { const i = AREAS.findIndex((a) => a.id === u.area); return i < 0 ? 99 : i; };
  const operators = data.users.filter((u) => u.role === "operator").sort((a, b) => areaIdx(a) - areaIdx(b) || a.name.localeCompare(b.name));
  const owners = (site: Site, field: DateField) =>
    operators.filter((u) => u.stages.some((s) => s.site === site && s.field === field));

  const online = operators.filter((u) => u.online).length;
  const pendingAll = SITES.reduce((t, site) => t + SITE_INFO[site].dates.reduce((x, d) => x + (data.pending[`${site}|${d.key}`] ?? 0), 0), 0);
  const today = operators.reduce((t, u) => t + u.today, 0);
  const seen = (u: LiveUser) => (u.online ? "En línea" : u.last_seen ? `Visto ${u.last_seen.slice(0, 10) === data.now.slice(0, 10) ? time(u.last_seen) : fmtDate(u.last_seen.slice(0, 10))}` : "Nunca entró");
  const initials = (n: string) => n.split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase();
  const chosen = sel ? data.users.find((u) => u.id === sel) ?? null : null;
  // Etiqueta corta de la etapa (el check del chofer se muestra como su entrega)
  const fieldLabel = (site: Site, field: string) => (field === "entrega_transportista" ? "su entrega ✓" : field.startsWith("d_") ? stageLabel(site, field as DateField) : FIELD_LABEL[field] ?? field);
  // Una entrega del chofer guarda la fecha y su check al mismo tiempo: se ve una sola línea
  const regs = data.events.filter((e) => (e.old_value || e.new_value) && (e.field !== "entrega_transportista"
    || !data.events.some((o) => o.field === "d_entrega" && o.user_id === e.user_id && o.guias === e.guias && o.at.slice(0, 16) === e.at.slice(0, 16))));
  const items: Item[] = [
    ...regs.map((e) => ({ key: `r${e.id}`, at: e.at, fresh: e.id, t: "reg" as const, e })),
    ...(data.notes ?? []).map((x) => ({ key: `n${x.id}`, at: x.at, fresh: -x.id, t: "note" as const, x })),
    ...(data.receptions ?? []).map((x) => ({ key: `c${x.id}`, at: x.at, fresh: -100000 - x.id, t: "rec" as const, x })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageTitle title="En vivo" sub="Quién está conectado, qué le falta a cada encargado y todo lo que pasa, al instante. Toca a una persona para ver solo lo suyo.">
        <span className="flex items-center gap-2 rounded-full bg-sb-surface-container-low px-3 py-1 text-[11px] text-sb-on-surface-variant">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sb-primary opacity-40" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-sb-primary" />
          </span>
          Actualizado {time(data.now)}:{data.now.slice(17, 19)}
        </span>
      </PageTitle>

      {/* Resumen */}
      <Card className="grid grid-cols-3 divide-x divide-sb-outline-variant/40">
        {([["En línea", <>{online}<span className="text-sm font-normal text-sb-on-surface-variant"> / {operators.length}</span></>, "encargados"], ["Pendientes", pendingAll.toLocaleString("es-PE"), "unidades por registrar"], ["Hoy", today.toLocaleString("es-PE"), "fechas registradas"]] as const).map(([l, v, d]) => (
          <div key={l} className="min-w-0 px-3 py-3 sm:px-4">
            <p className="truncate text-[10px] font-medium uppercase tracking-wider text-sb-on-surface-variant">{l}</p>
            <p className="mt-1 text-2xl font-semibold leading-none tabular-nums">{v}</p>
            <p className="mt-1 truncate text-[10px] text-sb-on-surface-variant">{d}</p>
          </div>
        ))}
      </Card>

      {/* Encargados */}
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {!operators.length && (
          <Card className="p-5 text-sm text-sb-on-surface-variant sm:col-span-2 xl:col-span-3">
            Aún no hay encargados. Créalos en <Link href="/admins" className="underline">Usuarios</Link> y asígnales sus etapas.
          </Card>
        )}
        {operators.map((u) => {
          const pend = u.stages.reduce((t, s) => t + (data.pending[`${s.site}|${s.field}`] ?? 0), 0);
          return (
            <Card key={u.id} role="button" tabIndex={0} aria-pressed={sel === u.id} title="Ver solo su actividad"
              onClick={() => setSel(sel === u.id ? null : u.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(sel === u.id ? null : u.id); } }}
              className={cn("flex min-w-0 cursor-pointer flex-col gap-3 p-4 outline-none transition-shadow", sel === u.id ? "ring-2 ring-sb-primary" : "hover:ring-1 hover:ring-sb-outline-variant focus-visible:ring-2 focus-visible:ring-sb-primary")}>
              <div className="flex min-w-0 items-center gap-3">
                <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sb-surface-container text-xs font-bold">
                  {initials(u.name)}
                  <span className={cn("absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-sb-surface", u.online ? "bg-sb-primary" : "bg-sb-outline")} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[10px] font-medium uppercase tracking-wider text-sb-on-surface-variant">
                    {areaOf(u.area) && u.area !== "CUSTOM" ? areaOf(u.area)!.label : "Encargado"}{u.carrier ? ` · ${u.carrier}` : ""}
                  </p>
                  <p className="truncate text-sm font-semibold">{u.name}</p>
                  <p className={cn("truncate text-[11px]", u.online ? "font-medium text-sb-primary" : "text-sb-on-surface-variant")}>{seen(u)}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 divide-x divide-sb-outline-variant/40 rounded-2xl bg-sb-surface-container-low py-2 text-center">
                {([[pend.toLocaleString("es-PE"), "pendientes", pend > 0], [u.today, "registró hoy", false], [time(u.lastAction), "última acción", false]] as const).map(([v, l, warn]) => (
                  <div key={l} className="min-w-0 px-1">
                    <p className={cn("text-lg font-semibold leading-tight tabular-nums", warn && "text-sb-late")}>{v}</p>
                    <p className="truncate text-[10px] text-sb-on-surface-variant">{l}</p>
                  </div>
                ))}
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                {!u.stages.length && <span className="text-[11px] text-sb-on-surface-variant">Sin etapas asignadas</span>}
                {u.stages.map((s) => {
                  const n = data.pending[`${s.site}|${s.field}`] ?? 0;
                  return (
                    <Link key={`${s.site}${s.field}`} href={`/units/${s.site.toLowerCase()}?pending=${s.field}`} onClick={(e) => e.stopPropagation()}
                      className="flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-2 text-xs transition-colors hover:bg-sb-surface-container-low">
                      <span className="shrink-0 rounded-md bg-sb-surface-container px-1.5 py-0.5 text-[10px] font-semibold">{s.site}</span>
                      <span className="min-w-0 flex-1 truncate" title={stageLabel(s.site, s.field)}>{stageLabel(s.site, s.field)}</span>
                      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums", n ? "bg-sb-late-soft text-sb-late" : "bg-sb-surface-container text-sb-on-surface-variant")}>{n.toLocaleString("es-PE")}</span>
                    </Link>
                  );
                })}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[1fr_1.3fr]">
        {/* Bandeja por etapa */}
        <div className="flex min-w-0 flex-col gap-4">
          {SITES.map((site) => (
            <Card key={site} className="min-w-0 overflow-hidden">
              <div className="border-b border-sb-outline-variant/40 px-4 py-3">
                <h3 className="text-sm font-semibold">{SITE_INFO[site].title}</h3>
              </div>
              <div className="flex flex-col p-1.5">
                {SITE_INFO[site].dates.map((d) => {
                  const who = owners(site, d.key);
                  const n = data.pending[`${site}|${d.key}`] ?? 0;
                  return (
                    <Link key={d.key} href={`/units/${site.toLowerCase()}?pending=${d.key}`} className="flex min-w-0 items-center gap-3 rounded-xl px-2.5 py-2 text-xs transition-colors hover:bg-sb-surface-container-low">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{d.step}</span>
                        <span className={cn("block truncate text-[10px]", who.length ? "text-sb-on-surface-variant" : n ? "font-semibold text-sb-late" : "text-sb-on-surface-variant")}>
                          {d.action} · {who.length ? who.map((u) => u.name).join(", ") : "sin encargado"}
                        </span>
                      </span>
                      <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums", n ? "bg-sb-surface-container-high" : "text-sb-on-surface-variant")}>{n.toLocaleString("es-PE")}</span>
                    </Link>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>

        {/* Actividad: registros (agrupados), avisos del chofer y confirmaciones del cliente */}
        <Card className="min-w-0 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-sb-outline-variant/40 px-4 py-3">
            <h3 className="text-sm font-semibold">Actividad</h3>
            {chosen && (
              <button type="button" onClick={() => setSel(null)} className="sb-pill ml-auto flex items-center gap-1.5 rounded-full bg-sb-primary-soft px-3 py-1 text-[11px] font-semibold text-sb-primary">
                {chosen.name} <X className="h-3 w-3" />
              </button>
            )}
          </div>
          {!items.length && <p className="px-4 py-10 text-center text-xs text-sb-on-surface-variant">{chosen ? `Sin actividad de ${chosen.name}.` : "Sin actividad todavía."}</p>}
          <ul className="scroll-hidden max-h-[640px] overflow-y-auto p-1.5">
            {items.map((it) => (
              <li key={it.key} className={cn("flex min-w-0 items-start gap-3 rounded-xl px-2.5 py-2.5 text-xs transition-colors duration-1000", fresh.has(it.fresh) && "bg-sb-primary-soft")}>
                <span className="w-11 shrink-0 pt-0.5 font-mono text-[11px] text-sb-on-surface-variant" title={it.at}>{it.at.slice(0, 10) === data.now.slice(0, 10) ? time(it.at) : fmtDate(it.at.slice(0, 10)).slice(0, 5)}</span>
                {it.t === "reg" && (() => {
                  const e = it.e;
                  return (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="break-words">
                          <b>{e.user_name ?? "Usuario eliminado"}</b>
                          {e.user_role && e.user_role !== "operator" && <span className="text-sb-on-surface-variant"> ({ROLE_LABEL[e.user_role]})</span>}
                          {" · "}{e.old_value ? "corrigió" : e.new_value ? "registró" : "quitó"} <b>{fieldLabel(e.site, e.field)}</b>
                          {e.old_value ? <> de {val(e.field, e.old_value)} a {val(e.field, e.new_value)}</> : e.new_value ? <>: {val(e.field, e.new_value)}</> : null}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-sb-on-surface-variant">
                          {e.site} · {e.n === 1 ? <Link href={`/units/${e.site.toLowerCase()}?q=${e.chassis}`} className="font-mono hover:underline">{e.chassis}</Link> : `${e.n.toLocaleString("es-PE")} unidades`}
                          {e.guias ? ` · guía ${e.guias}` : ""}
                        </p>
                      </div>
                      {canFix && e.field.startsWith("d_") && e.new_value && (
                        <button type="button" onClick={() => setFix(e)} title="Cambiar o quitar esta fecha"
                          className="sb-pill flex shrink-0 items-center gap-1 rounded-full border border-sb-outline-variant px-2.5 py-1 text-[11px] font-semibold hover:border-sb-primary">
                          <PenLine className="h-3 w-3" /> Corregir
                        </button>
                      )}
                    </>
                  );
                })()}
                {it.t === "note" && (
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 break-words">
                      <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <b>{it.x.driver}</b> avisó en ruta: <b>{routeNoteLabel(it.x.kind)}</b>
                      {it.x.delay_days > 0 && <span className="rounded-full bg-amber-500/15 px-2 text-[10px] font-semibold text-amber-700 dark:text-amber-300">+{it.x.delay_days} {it.x.delay_days === 1 ? "día" : "días"}</span>}
                    </p>
                    {it.x.note && <p className="mt-0.5 truncate text-[11px] text-sb-on-surface-variant">«{it.x.note}»</p>}
                  </div>
                )}
                {it.t === "rec" && (
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 break-words">
                      <Checks first second obs={it.x.kind === "observacion"} size="sm" />
                      <b>{it.x.user_name ?? "Cliente"}</b> {it.x.kind === "observacion" ? "recibió con observación" : "confirmó: entregado"}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-sb-on-surface-variant">{it.x.site} · guía {it.x.guia} · {it.x.units} unidades{it.x.note ? ` · «${it.x.note}»` : ""}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <FixSheet e={fix} onClose={() => setFix(null)} />
    </div>
  );
}

/** Corregir un registro (empresa): cambiar la fecha o quitarla, en todas las unidades de ese registro */
function FixSheet({ e, onClose }: { e: LiveEvent | null; onClose: () => void }) {
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<number | null>(null);
  // Al abrir otro registro, la fecha parte de la registrada
  if (e && shown !== e.id) { setShown(e.id); setDate(e.new_value ?? ""); }
  async function save(value: string | null) {
    if (!e) return;
    setBusy(true);
    const r = await fetch("/api/units", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: e.ids, changes: { [e.field]: value } }) });
    const j = await r.json().catch(() => ({ error: "Error del servidor" }));
    setBusy(false);
    if (!r.ok) return toast.danger(j.error ?? "No se pudo corregir");
    toast.success(value ? `Fecha corregida: ${fmtDate(value)}` : "Fecha quitada", { description: `${e.n.toLocaleString("es-PE")} ${e.n === 1 ? "unidad" : "unidades"}${j.skipped ? ` · ${j.skipped} no se pudieron cambiar` : ""}` });
    onClose();
  }
  return (
    <Sheet open={!!e} onClose={onClose} busy={busy} size="sm" icon={PenLine} title="Corregir registro"
      sub={e ? `${e.user_name ?? ""} · ${stageLabel(e.site, e.field as DateField)} · ${e.n.toLocaleString("es-PE")} ${e.n === 1 ? "unidad" : "unidades"}${e.guias ? ` · guía ${e.guias}` : ""}` : ""}
      footer={<>
        <Button variant="secondary" className="rounded-full text-sb-late" onPress={() => save(null)} isDisabled={busy}><X className="h-4 w-4" /> Quitar fecha</Button>
        <Button variant="primary" className="rounded-full" onPress={() => save(date)} isDisabled={busy || !date || date === e?.new_value}><Check className="h-4 w-4" /> Guardar</Button>
      </>}>
      <div className="flex flex-col gap-1 text-[11px] text-sb-on-surface-variant">Fecha correcta
        <DatePicker label="Fecha correcta" value={date} onChange={setDate} />
      </div>
    </Sheet>
  );
}
