"use client";
import { useEffect, useState } from "react";
import { Check, History, MessageSquareWarning, Search, X } from "lucide-react";
import { Card } from "@/components/ui";
import { Kind } from "@/components/Kinds";
import { DATA_EVENT } from "@/components/UploadCenter";
import { fmtDate } from "@/lib/hsp";
import { cn } from "@/lib/cn";

/** Guía entregada: ✓ el transportista registró la entrega · ✓✓ el cliente confirmó lo recibido */
export type Delivery = {
  guia: string; site: string; dealer: string | null; district: string | null; driver: string | null; delivered_on: string | null; total: number; w2: number; w3: number;
  kind: string | null; note: string | null; received_on: string | null; received_by: string | null; delivered_by: string | null; carrier_check: boolean;
};

const n = (v: number) => Number(v ?? 0).toLocaleString("es-PE");

/**
 * Los dos checks, como en WhatsApp: ✓ azul = el chofer entregó · ✓✓ azules juntos = el cliente también confirmó → Entregado.
 * Al confirmarse, el segundo check entra y se une al primero. Si el cliente recibió con observación, los dos van en rojo.
 */
export function Checks({ first, second, obs, size = "md" }: { first: boolean; second: boolean; obs?: boolean; size?: "sm" | "md" }) {
  const both = first && second;
  const one = first || second;
  // Azul de «leído» cuando hay check; rojo si llegó con observación; ámbar si solo confirmó el cliente (falta el chofer)
  const tone = obs && second ? "text-sb-late" : both || (first && !second) ? "text-[#2fa8e6]" : one ? "text-amber-500" : "text-sb-on-surface-variant opacity-30";
  const h = size === "sm" ? "h-3.5 w-3.5" : "h-[18px] w-[18px]";
  return (
    <span className={cn("relative inline-flex shrink-0 items-center", size === "sm" ? "h-4 w-6" : "h-6 w-8", tone, both && "dc-done")}
      aria-label={both ? (obs ? "Entregado con observación" : "Entregado: confirmaron el chofer y el cliente") : first ? "Entregó el chofer, falta el cliente" : second ? "Recibió el cliente, falta el chofer" : "Sin entregar"}>
      <Check className={cn("absolute left-0", h)} strokeWidth={3} />
      {both && <Check className={cn("dc-second absolute", size === "sm" ? "left-[5px]" : "left-[7px]", h)} strokeWidth={3} />}
    </span>
  );
}

/**
 * Historial de entregas con doble check. Lo ven el cliente (sus guías), el transportista (lo que entregó) y la empresa.
 * Una guía con un solo check = el transportista entregó pero el cliente aún no confirma lo recibido.
 */
export function DeliveryHistory({ highlight, title = "Historial de entregas" }: { highlight?: Set<string>; title?: string }) {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "one" | "two">("all");
  const [rows, setRows] = useState<Delivery[] | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const again = () => setReload((x) => x + 1);
    window.addEventListener(DATA_EVENT, again);
    return () => window.removeEventListener(DATA_EVENT, again);
  }, []);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      fetch(`/api/entrega?${new URLSearchParams({ received: "1", q: q.trim() })}`).then((r) => r.json()).then((j) => { if (alive) setRows(j.rows ?? []); }).catch(() => {});
    }, q ? 250 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [q, reload, highlight]);

  // Doble check solo con los dos registros: el del transportista y el del cliente
  const received = (r: Delivery) => !!r.kind;
  const two = (r: Delivery) => r.carrier_check && received(r);
  const oneCount = (rows ?? []).filter((r) => !two(r)).length;
  const shown = (rows ?? []).filter((r) => only === "all" || (only === "two") === two(r));

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-sb-outline-variant/40 px-4 py-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sb-surface-container text-sb-on-surface-variant"><History className="h-[18px] w-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="flex flex-wrap items-center gap-x-3 text-[11px] text-sb-on-surface-variant">
            <span className="inline-flex items-center gap-1"><Checks first second={false} size="sm" /> chofer</span>
            <span className="inline-flex items-center gap-1"><Checks first second size="sm" /> cliente · entregado</span>
          </p>
        </div>
        <label className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sb-on-surface-variant" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar guía, dealer, distrito o chofer"
            className="h-10 w-full rounded-full border border-sb-outline-variant bg-sb-surface pl-9 pr-8 text-sm outline-none transition-colors focus:border-sb-on-surface" />
          {q && <button type="button" aria-label="Limpiar" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-sb-on-surface-variant hover:bg-sb-surface-container"><X className="h-3.5 w-3.5" /></button>}
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
        <div className="flex rounded-full bg-sb-surface-container p-0.5">
          {([["all", "Todas", rows?.length ?? 0], ["one", "Falta confirmar", oneCount], ["two", "Entregado", (rows?.length ?? 0) - oneCount]] as const).map(([k, l, c]) => (
            <button key={k} type="button" onClick={() => setOnly(k)} aria-pressed={only === k}
              className={cn("sb-pill flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold",
                only === k ? "bg-sb-surface text-sb-on-surface shadow-sm" : "text-sb-on-surface-variant hover:text-sb-on-surface")}>
              {k === "one" && <Checks first second={false} size="sm" />}{k === "two" && <Checks first second size="sm" />}
              {l}<span className="tabular-nums opacity-60">{n(c)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col p-1.5">
        {!rows && <div className="m-2 h-16 animate-pulse rounded-xl bg-sb-surface-container-low" />}
        {rows && !shown.length && <p className="px-4 py-6 text-center text-xs text-sb-on-surface-variant">{q ? `Nada coincide con «${q}».` : only === "one" ? "Todas las entregas tienen doble check." : only === "two" ? "Ninguna entrega tiene los dos registros todavía." : "Todavía no hay entregas registradas."}</p>}
        {shown.map((h) => {
          const obs = h.kind === "observacion";
          const done = two(h);
          // El detalle (quién y cuándo) queda al pasar el mouse
          const detail = [
            h.carrier_check ? `✓ Entregó el chofer · ${fmtDate(h.delivered_on)}${h.driver ? ` · ${h.driver}` : ""}` : `Falta el registro del chofer${h.driver ? ` (${h.driver})` : ""}`,
            received(h) ? `✓✓ Recibió el cliente · ${fmtDate(h.received_on)}${h.received_by ? ` · ${h.received_by}` : ""}` : "Falta que el cliente confirme",
          ].join("\n");
          return (
            <div key={h.guia} title={detail} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-700", highlight?.has(h.guia) && "bg-sb-primary-soft")}>
              <Checks first={h.carrier_check} second={received(h)} obs={obs} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-mono text-sm font-semibold">{h.guia}</span>
                  {(h.w2 > 0 || !h.w3) && <Kind v={h.w2} k="w2" />}{h.w3 > 0 && <Kind v={h.w3} k="w3" short />}
                </p>
                <p className="truncate text-[11px] text-sb-on-surface-variant">{h.dealer ?? "—"}{h.district ? ` · ${h.district}` : ""}</p>
                {h.note && <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-sb-surface-container-low px-2 py-1 text-xs"><MessageSquareWarning className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sb-late" />{h.note}</p>}
              </div>
              <div className="shrink-0 text-right">
                <p className={cn("text-xs font-semibold", done ? (obs ? "text-sb-late" : "text-[#2fa8e6]") : h.carrier_check || received(h) ? "text-amber-600 dark:text-amber-400" : "text-sb-on-surface-variant")}>
                  {done ? (obs ? "Con observación" : "Entregado") : received(h) ? "Falta el chofer" : h.carrier_check ? "Falta el cliente" : "Sin confirmar"}
                </p>
                <p className="text-[10px] tabular-nums text-sb-on-surface-variant">{n(h.total)} unid.</p>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
