"use client";
import { useState } from "react";
import { Button } from "@heroui/react";
import { Calculator, Check } from "lucide-react";
import { ANNUAL_MONTHS, EXTRA_TEAM, EXTRA_UNIT, HOUR, IGV, PLANS, bestPlan, quote, soles, type PlanId, type Usage } from "@/lib/pricing";
import { cn } from "@/lib/cn";

/** Selector con el estilo de botones del sistema (cápsula con la opción elegida resaltada) */
function Seg<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex w-fit rounded-full bg-sb-surface-container p-0.5">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={cn("sb-pill rounded-full px-3 py-1 text-[11px] font-semibold", value === o.id ? "bg-sb-surface text-sb-on-surface shadow-sm" : "text-sb-on-surface-variant hover:text-sb-on-surface")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Cobro sugerido de una empresa según su uso real (unidades al mes y cuentas de su equipo): el plan que le conviene,
 * el detalle de la cuota y, con un clic, se aplica a su licencia (plan y cuota mensual o anual).
 */
export function PriceQuote({ usage, current, onApply }: {
  usage: Usage; current: { plan: string; fee: number | null; cycle: string };
  onApply: (p: { plan: PlanId; fee: number; cycle: "mensual" | "anual" }) => Promise<boolean>;
}) {
  const best = bestPlan(usage);
  const [planId, setPlanId] = useState<PlanId>((PLANS.find((p) => p.id === current.plan)?.id) ?? best.plan.id);
  const [cycle, setCycle] = useState<"mensual" | "anual">(current.cycle === "anual" ? "anual" : "mensual");
  const [busy, setBusy] = useState(false);
  const q = quote(PLANS.find((p) => p.id === planId)!, usage);
  const fee = cycle === "anual" ? q.annual : q.monthly;
  const applied = current.plan === planId && current.cycle === cycle && Number(current.fee) === fee;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-sb-outline-variant/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold"><Calculator className="h-3.5 w-3.5" /> Cobro sugerido</p>
        <span className="text-[11px] text-sb-on-surface-variant">
          ~{usage.unitsPerMonth.toLocaleString("es-PE")} unidades/mes · {usage.team} del equipo · {usage.clients} de clientes (gratis)
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Seg value={planId} onChange={setPlanId} options={PLANS.map((p) => ({ id: p.id, label: p.id === best.plan.id ? `${p.id} ★` : p.id }))} />
        <Seg value={cycle} onChange={setCycle} options={[{ id: "mensual", label: "Mensual" }, { id: "anual", label: "Anual" }]} />
      </div>
      <div className="flex flex-col gap-1 text-[11px]">
        {q.lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-3"><span className="text-sb-on-surface-variant">{l.label}</span><span className="shrink-0 tabular-nums">{soles(l.amount)}</span></div>
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-2 border-t border-sb-outline-variant/40 pt-2">
        <div>
          <p className="text-lg font-bold tabular-nums leading-none">{soles(fee)} <span className="text-xs font-medium text-sb-on-surface-variant">{cycle === "anual" ? "al año" : "al mes"} + IGV</span></p>
          <p className="mt-1 text-[11px] text-sb-on-surface-variant">
            {cycle === "anual" ? `Paga ${ANNUAL_MONTHS} meses, usa 12 · ` : `Anual: ${soles(q.annual)} (2 meses gratis) · `}
            con IGV {soles(Math.round(fee * (1 + IGV)))} · ~{soles(Math.round(q.perUnit * 100) / 100)} por unidad
          </p>
          <p className="text-[11px] text-sb-on-surface-variant">Implementación (una vez): {soles(q.setup)} · incluye {q.plan.support} h de mejoras al mes</p>
        </div>
        <Button size="sm" className="rounded-full" isDisabled={busy || applied}
          onPress={async () => { setBusy(true); await onApply({ plan: planId, fee, cycle }); setBusy(false); }}>
          {applied ? <><Check className="h-3.5 w-3.5" /> Aplicado</> : busy ? "Aplicando…" : "Aplicar a la licencia"}
        </Button>
      </div>
    </div>
  );
}

/** La lista de precios y las reglas de cobro, para tenerlas a la vista al conversar con una empresa */
export function PriceList() {
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="grid gap-3 md:grid-cols-3">
        {PLANS.map((p) => (
          <div key={p.id} className="flex flex-col gap-1.5 rounded-2xl bg-sb-surface-container-low p-4">
            <p className="text-sm font-semibold">{p.id}</p>
            <p className="text-2xl font-bold tabular-nums">{soles(p.monthly)}<span className="text-xs font-medium text-sb-on-surface-variant"> /mes + IGV</span></p>
            <p className="text-[11px] text-sb-on-surface-variant">{p.blurb}</p>
            <ul className="mt-1 flex flex-col gap-0.5 text-[11px]">
              <li>{p.units.toLocaleString("es-PE")} unidades al mes</li>
              <li>{p.team} cuentas del equipo</li>
              <li>Clientes y dealers ilimitados, gratis</li>
              <li>{p.support} h de mejoras al mes</li>
              <li>Implementación: {soles(p.setup)} (una vez)</li>
            </ul>
          </div>
        ))}
      </div>
      <ul className="grid gap-1 text-[11px] text-sb-on-surface-variant sm:grid-cols-2">
        <li>• Unidad por encima del plan: {soles(EXTRA_UNIT)}</li>
        <li>• Cuenta del equipo adicional: {soles(EXTRA_TEAM)} al mes</li>
        <li>• Pago anual: se pagan {ANNUAL_MONTHS} meses y se usan 12</li>
        <li>• Desarrollo a medida fuera del plan: {soles(HOUR)} la hora</li>
        <li>• Precios en soles sin IGV (18 % en la factura)</li>
        <li>• El plan sugerido (★) es el que le sale más barato con su uso real</li>
      </ul>
    </div>
  );
}
