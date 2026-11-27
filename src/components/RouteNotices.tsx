"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button, toast } from "@heroui/react";
import { CircleDot, CloudRain, MapPin, MessageSquareWarning, Mountain, Send, TrafficCone, TriangleAlert, Truck, Wrench, type LucideIcon } from "lucide-react";
import { Sheet } from "@/components/modal/Sheet";
import { DATA_EVENT } from "@/components/UploadCenter";
import { fmtDate } from "@/lib/hsp";
import { cn } from "@/lib/cn";
import { MAX_DELAY_DAYS, ROUTE_NOTE_KINDS, routeNoteLabel, type RouteNote } from "@/lib/route-notes";

/**
 * Avisos de ruta: lo que informa el conductor durante el tránsito (falla mecánica, llanta pinchada, huaico…)
 * y la llegada aproximada que resulta. Parpadea para que se vea al entrar, y cada cuenta ve solo lo suyo.
 */

const ICON: Record<string, LucideIcon> = { falla: Wrench, llanta: CircleDot, huaico: Mountain, clima: CloudRain, control: TrafficCone, otro: MessageSquareWarning };
const field = "w-full rounded-xl border border-sb-outline-variant bg-sb-surface px-3 text-sm text-sb-on-surface outline-none focus:border-sb-on-surface";

/** «hace 2 h», «ayer 18:40»… */
function ago(at: string) {
  const d = new Date(String(at).replace(" ", "T"));
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (!Number.isFinite(min)) return "";
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`;
  return `${fmtDate(String(at).slice(0, 10))} ${String(at).slice(11, 16)}`;
}

/** Avisos activos que ve esta cuenta (se recargan con cada cambio de datos y cada minuto) */
export function useRouteNotes(opts: { site?: string; driver?: string } = {}) {
  const [data, setData] = useState<{ notes: RouteNote[]; canReport: boolean } | null>(null);
  const qs = new URLSearchParams(Object.entries(opts).filter(([, v]) => v) as [string, string][]).toString();
  const load = useCallback(() => {
    fetch(`/api/avisos${qs ? `?${qs}` : ""}`).then((r) => (r.ok ? r.json() : null)).then((j) => j && setData({ notes: j.notes ?? [], canReport: !!j.canReport })).catch(() => {});
  }, [qs]);
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    window.addEventListener(DATA_EVENT, load);
    return () => { clearInterval(t); window.removeEventListener(DATA_EVENT, load); };
  }, [load]);
  return { notes: data?.notes ?? null, canReport: data?.canReport ?? false, reload: load };
}

/** Punto que late, para llamar la atención sin mover el resto de la pantalla */
const Beacon = ({ className }: { className?: string }) => (
  <span className={cn("relative flex h-2.5 w-2.5 shrink-0", className)} aria-hidden>
    <span className="absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75 motion-safe:animate-ping" />
    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
  </span>
);

export function RouteNoteCard({ n, compact = false }: { n: RouteNote; compact?: boolean }) {
  const Icon = ICON[n.kind] ?? TriangleAlert;
  const city = n.site === "PCL" ? "Pucallpa" : "Yurimaguas";
  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-500/40 bg-amber-500/[0.07] p-3">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300"><Icon className="h-[18px] w-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Beacon />
            <b className="text-sm font-semibold">{routeNoteLabel(n.kind)}</b>
            <span className="text-[11px] text-sb-on-surface-variant">· {ago(n.created_at)}</span>
          </p>
          <p className="mt-0.5 text-[12px] text-sb-on-surface-variant">
            <Truck className="mr-1 inline h-3 w-3 align-[-2px]" />Conductor <b className="font-semibold text-sb-on-surface">{n.driver}</b>{n.plate ? ` · placa ${n.plate}` : ""}
            {!compact && n.districts ? <> · <MapPin className="mr-0.5 inline h-3 w-3 align-[-2px]" />{city} → {n.districts}</> : null}
          </p>
          {n.note && <p className="mt-1.5 rounded-xl bg-sb-surface/70 px-2.5 py-1.5 text-[13px] leading-snug">«{n.note}»</p>}
          {!compact && n.dealers && <p className="mt-1 truncate text-[11px] text-sb-on-surface-variant" title={n.dealers}>Para {n.dealers}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[10px] uppercase tracking-wider text-sb-on-surface-variant">Llegada aprox.</p>
          <p className="text-base font-semibold tabular-nums">{n.eta ? fmtDate(n.eta) : "—"}</p>
          <p className={cn("text-[11px] font-semibold", n.delay_days ? "text-amber-700 dark:text-amber-300" : "text-sb-on-surface-variant")}>
            {n.delay_days ? `+${n.delay_days} ${n.delay_days === 1 ? "día" : "días"}` : "a tiempo"}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Lista en la propia pantalla (camiones en ruta, portal del cliente…). No muestra nada si no hay avisos. */
export function RouteNoticeList({ site, title = "Avisos en ruta" }: { site?: string; title?: string }) {
  const { notes } = useRouteNotes({ site });
  if (!notes?.length) return null;
  return (
    <section aria-live="polite" className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><Beacon /> {title} <span className="rounded-full bg-amber-500/15 px-2 text-[11px] text-amber-700 dark:text-amber-300">{notes.length}</span></h3>
      {notes.map((n) => <RouteNoteCard key={n.id} n={n} />)}
    </section>
  );
}

/** Píldora de la barra de arriba: parpadea mientras haya avisos activos y abre la lista */
export function RouteNoticePill() {
  const { notes } = useRouteNotes();
  const [open, setOpen] = useState(false);
  if (!notes?.length) return null;
  const label = notes.length === 1 ? "1 aviso en ruta" : `${notes.length} avisos en ruta`;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title={label} aria-label={`${label}: ver qué informaron los conductores`}
        className="sb-pill flex items-center gap-2 rounded-full border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-800 motion-safe:animate-pulse dark:text-amber-200">
        <Beacon /><TriangleAlert className="h-3.5 w-3.5" /><span className="hidden sm:inline">{label}</span><span className="sm:hidden">{notes.length}</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} size="lg" icon={TriangleAlert} title="Avisos en ruta"
        footer={<Link href="/avisos" onClick={() => setOpen(false)} className="sb-pill rounded-full border border-sb-outline-variant px-4 py-2 text-center text-xs font-semibold">Ver todos los avisos</Link>}>
        {notes.map((n) => <RouteNoteCard key={n.id} n={n} />)}
      </Sheet>
    </>
  );
}

/** Formulario del conductor: qué pasó, detalle y días de demora */
export function ReportRouteNote({ site, driver, open, onClose, onSent }: { site: string; driver: string; open: boolean; onClose: () => void; onSent?: () => void }) {
  const [kind, setKind] = useState("");
  const [note, setNote] = useState("");
  const [days, setDays] = useState(1);
  const [busy, setBusy] = useState(false);
  // Al cerrar queda limpio para el próximo aviso
  const close = () => { setKind(""); setNote(""); setDays(1); onClose(); };

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!kind) return toast.danger("Elige qué pasó");
    if (kind === "otro" && !note.trim()) return toast.danger("Cuenta brevemente qué pasó");
    setBusy(true);
    const r = await fetch("/api/avisos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site, driver, kind, note, delayDays: days }) });
    const j = await r.json().catch(() => ({ error: "Error del servidor" }));
    setBusy(false);
    if (!r.ok) return toast.danger(j.error);
    toast.success("Aviso enviado", { description: `Llegada aprox.: ${fmtDate(j.eta)}`, timeout: 6000 });
    onSent?.(); close();
  }

  return (
    <Sheet open={open} onClose={close} busy={busy} icon={TriangleAlert} title="Informar demora en ruta" onSubmit={send}
      sub={driver}
      summary={kind ? `+${days} ${days === 1 ? "día" : "días"}` : undefined}
      footer={<>
        <Button variant="secondary" className="rounded-full" onPress={close} isDisabled={busy}>Cancelar</Button>
        <Button type="submit" variant="primary" className="rounded-full" isDisabled={busy || !kind}><Send className="h-4 w-4" /> {busy ? "Enviando…" : "Enviar aviso"}</Button>
      </>}>
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] text-sb-on-surface-variant">¿Qué pasó?</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ROUTE_NOTE_KINDS.map((k) => {
            const Icon = ICON[k.id];
            return (
              <button key={k.id} type="button" onClick={() => setKind(k.id)} aria-pressed={kind === k.id}
                className={cn("flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors",
                  kind === k.id ? "border-amber-500 bg-amber-500/15 text-amber-900 dark:text-amber-100" : "border-sb-outline-variant/70 bg-sb-surface hover:border-amber-500/60")}>
                <Icon className="h-4 w-4 shrink-0" />{k.label}
              </button>
            );
          })}
        </div>
      </div>
      <label className="flex flex-col gap-1 text-[11px] text-sb-on-surface-variant">Detalle{kind === "otro" ? "" : " (opcional)"}
        <textarea rows={3} maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} className={cn(field, "py-2")}
          placeholder="Ej.: llanta pinchada en Aguaytía" />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] text-sb-on-surface-variant">Días de demora</span>
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: Math.min(MAX_DELAY_DAYS, 5) + 1 }, (_, d) => (
            <button key={d} type="button" onClick={() => setDays(d)} aria-pressed={days === d}
              className={cn("sb-pill rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors",
                days === d ? "border-sb-primary bg-sb-primary text-sb-on-primary" : "border-sb-outline-variant bg-sb-surface hover:border-sb-primary")}>
              {d === 0 ? "Ninguno" : `+${d} ${d === 1 ? "día" : "días"}`}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
