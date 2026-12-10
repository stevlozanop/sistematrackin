"use client";
import { useState } from "react";
import { Button, toast } from "@heroui/react";
import { Calculator, Check, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { Sheet } from "@/components/modal/Sheet";
import { IGV, bestPlan, cleanPricing, quote, soles, type Plan, type Pricing, type Usage } from "@/lib/pricing";
import { cn } from "@/lib/cn";

/** Selector con el estilo de botones del sistema (cápsula con la opción elegida resaltada) */
function Seg<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex w-fit max-w-full flex-wrap rounded-full bg-sb-surface-container p-0.5">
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
 * Si los precios cambiaron después de aplicarlos, lo avisa para volver a aplicar.
 */
export function PriceQuote({ usage, pricing, current, onApply }: {
  usage: Usage; pricing: Pricing; current: { plan: string; fee: number | null; cycle: string };
  onApply: (p: { plan: string; fee: number; cycle: "mensual" | "anual" }) => Promise<boolean>;
}) {
  const best = bestPlan(usage, pricing);
  const [name, setName] = useState<string>(pricing.plans.find((p) => p.name === current.plan)?.name ?? best.plan.name);
  const [cycle, setCycle] = useState<"mensual" | "anual">(current.cycle === "anual" ? "anual" : "mensual");
  const [busy, setBusy] = useState(false);
  const plan = pricing.plans.find((p) => p.name === name) ?? best.plan;
  const q = quote(plan, usage, pricing);
  const fee = cycle === "anual" ? q.annual : q.monthly;
  const applied = current.plan === plan.name && current.cycle === cycle && Number(current.fee) === fee;
  // Su plan sigue existiendo pero su cuota ya no coincide con los precios de hoy (se subieron o bajaron)
  const outdated = current.fee !== null && pricing.plans.some((p) => p.name === current.plan) && current.plan === plan.name && current.cycle === cycle && !applied;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-sb-outline-variant/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold"><Calculator className="h-3.5 w-3.5" /> Cobro sugerido</p>
        <span className="text-[11px] text-sb-on-surface-variant">
          ~{usage.unitsPerMonth.toLocaleString("es-PE")} unidades/mes · {usage.team} del equipo · {usage.clients} de clientes (gratis)
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Seg value={plan.name} onChange={setName} options={pricing.plans.map((p) => ({ id: p.name, label: p.name === best.plan.name ? `${p.name} ★` : p.name }))} />
        <Seg value={cycle} onChange={setCycle} options={[{ id: "mensual", label: "Mensual" }, { id: "anual", label: "Anual" }]} />
      </div>
      <div className="flex flex-col gap-1 text-[11px]">
        {q.lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-3"><span className="text-sb-on-surface-variant">{l.label}</span><span className="shrink-0 tabular-nums">{soles(l.amount)}</span></div>
        ))}
      </div>
      {outdated && (
        <p className="rounded-xl bg-amber-500/15 px-3 py-2 text-[11px] font-medium text-amber-700 dark:text-amber-400">
          Los precios cambiaron: hoy paga {soles(Number(current.fee))} y con los precios actuales serían {soles(fee)}. Aplica para actualizar su cuota.
        </p>
      )}
      <div className="flex flex-wrap items-end justify-between gap-2 border-t border-sb-outline-variant/40 pt-2">
        <div>
          <p className="text-lg font-bold tabular-nums leading-none">{soles(fee)} <span className="text-xs font-medium text-sb-on-surface-variant">{cycle === "anual" ? "al año" : "al mes"} + IGV</span></p>
          <p className="mt-1 text-[11px] text-sb-on-surface-variant">
            {cycle === "anual" ? `Paga ${pricing.annualMonths} meses, usa 12 · ` : `Anual: ${soles(q.annual)} (${12 - pricing.annualMonths} meses gratis) · `}
            con IGV {soles(Math.round(fee * (1 + IGV)))} · ~{soles(Math.round(q.perUnit * 100) / 100)} por unidad
          </p>
          <p className="text-[11px] text-sb-on-surface-variant">Implementación (una vez): {soles(q.setup)} · incluye {plan.support} h de mejoras al mes</p>
        </div>
        <Button size="sm" className="rounded-full" isDisabled={busy || applied}
          onPress={async () => { setBusy(true); await onApply({ plan: plan.name, fee, cycle }); setBusy(false); }}>
          {applied ? <><Check className="h-3.5 w-3.5" /> Aplicado</> : busy ? "Aplicando…" : outdated ? "Actualizar cuota" : "Aplicar a la licencia"}
        </Button>
      </div>
    </div>
  );
}

/** La lista de planes y las reglas de cobro, para tenerlas a la vista; con «Editar planes» se cambian los precios */
export function PriceList({ pricing, saved, ready, onSaved }: { pricing: Pricing; saved: boolean; ready: boolean; onSaved: () => void }) {
  const [edit, setEdit] = useState(false);
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-sb-on-surface-variant">
          {saved ? "Estos son los planes vigentes." : "Planes de partida (todavía no se guardaron cambios)."} Si cambias un precio, cada empresa muestra «Los precios cambiaron» hasta que le actualices la cuota.
        </p>
        <Button size="sm" variant="secondary" className="rounded-full" onPress={() => setEdit(true)}><Pencil className="h-3.5 w-3.5" /> Editar planes</Button>
      </div>
      <div className={cn("grid gap-3", pricing.plans.length >= 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3")}>
        {pricing.plans.map((p) => (
          <div key={p.key} className="flex flex-col gap-1.5 rounded-2xl bg-sb-surface-container-low p-4">
            <p className="text-sm font-semibold">{p.name}</p>
            <p className="text-2xl font-bold tabular-nums">{soles(p.monthly)}<span className="text-xs font-medium text-sb-on-surface-variant"> /mes + IGV</span></p>
            {p.blurb && <p className="text-[11px] text-sb-on-surface-variant">{p.blurb}</p>}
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
        <li>• Unidad por encima del plan: {soles(pricing.extraUnit)}</li>
        <li>• Cuenta del equipo adicional: {soles(pricing.extraTeam)} al mes</li>
        <li>• Pago anual: se pagan {pricing.annualMonths} meses y se usan 12</li>
        <li>• Desarrollo a medida fuera del plan: {soles(pricing.hour)} la hora</li>
        <li>• Precios en soles sin IGV (18 % en la factura)</li>
        <li>• El plan sugerido (★) es el que le sale más barato con su uso real</li>
      </ul>
      {edit && <PlanEditor key={JSON.stringify(pricing)} initial={pricing} ready={ready} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); onSaved(); }} />}
    </div>
  );
}

type Row = { key: string; name: string; monthly: string; units: string; team: string; setup: string; support: string; blurb: string };
const toRow = (p: Plan): Row => ({ key: p.key, name: p.name, monthly: String(p.monthly), units: String(p.units), team: String(p.team), setup: String(p.setup), support: String(p.support), blurb: p.blurb });
const field = "h-9 w-full rounded-xl border border-sb-outline-variant bg-sb-surface px-3 text-sm text-sb-on-surface outline-none focus:border-sb-primary";

/** Editor de planes y precios: cambiar, agregar o quitar planes y los precios de los excedentes */
function PlanEditor({ initial, ready, onClose, onSaved }: { initial: Pricing; ready: boolean; onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState<Row[]>(initial.plans.map(toRow));
  const [extra, setExtra] = useState({ extraUnit: String(initial.extraUnit), extraTeam: String(initial.extraTeam), hour: String(initial.hour), annualMonths: String(initial.annualMonths) });
  const [busy, setBusy] = useState(false);
  const set = (i: number, k: keyof Row, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const draft = { plans: rows, ...extra };
  const check = cleanPricing(draft);

  const save = async () => {
    if (!check.pricing) return toast.danger(check.error ?? "Revisa los datos");
    setBusy(true);
    const r = await fetch("/api/dev/pricing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pricing: check.pricing }) });
    const j = await r.json().catch(() => ({ error: "Error del servidor" }));
    setBusy(false);
    if (!r.ok) return toast.danger(j.error);
    toast.success("Planes y precios guardados", { description: "Las empresas con otra cuota muestran «Los precios cambiaron» para actualizarla." });
    onSaved();
  };
  const num = (label: string, v: string, on: (v: string) => void, suffix?: string) => (
    <label className="flex min-w-0 flex-col gap-1 text-[11px] text-sb-on-surface-variant">{label}
      <span className="flex items-center gap-1.5"><input inputMode="decimal" className={field} value={v} onChange={(e) => on(e.target.value)} />{suffix && <span className="shrink-0">{suffix}</span>}</span>
    </label>
  );

  return (
    <Sheet open onClose={onClose} size="xl" icon={Tags} title="Planes y precios" busy={busy}
      sub="Precios en soles, sin IGV. Las cuotas que ya se aplicaron no cambian solas: cada empresa te avisará para actualizarla."
      summary={check.pricing ? `${check.pricing.plans.length} planes · desde ${soles(check.pricing.plans[0].monthly)} al mes` : <span className="text-sb-late">{check.error}</span>}
      footer={<>
        <Button size="sm" variant="secondary" className="rounded-full" onPress={onClose} isDisabled={busy}>Cancelar</Button>
        <Button size="sm" className="rounded-full" onPress={save} isDisabled={busy || !check.pricing || !ready}>{busy ? "Guardando…" : "Guardar precios"}</Button>
      </>}>
      {!ready && (
        <p className="rounded-xl bg-amber-500/15 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          Para guardar falta actualizar la base una vez: corre <b>npm run db:esquema</b>. Mientras tanto puedes ver y probar los cambios aquí.
        </p>
      )}
      {rows.map((r, i) => (
        <div key={r.key || i} className="flex flex-col gap-3 rounded-2xl border border-sb-outline-variant/60 p-3">
          <div className="flex items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] text-sb-on-surface-variant">Nombre del plan
              <input className={field} value={r.name} onChange={(e) => set(i, "name", e.target.value)} placeholder="Ej. Profesional" />
            </label>
            <Button size="sm" variant="ghost" className="rounded-full" isIconOnly aria-label={`Quitar el plan ${r.name}`} isDisabled={rows.length <= 1}
              onPress={() => setRows((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {num("Precio al mes", r.monthly, (v) => set(i, "monthly", v), "S/")}
            {num("Unidades al mes", r.units, (v) => set(i, "units", v))}
            {num("Cuentas del equipo", r.team, (v) => set(i, "team", v))}
            {num("Horas de mejoras", r.support, (v) => set(i, "support", v), "h")}
            {num("Implementación", r.setup, (v) => set(i, "setup", v), "S/")}
          </div>
          <label className="flex flex-col gap-1 text-[11px] text-sb-on-surface-variant">Descripción corta
            <input className={field} value={r.blurb} onChange={(e) => set(i, "blurb", e.target.value)} placeholder="Ej. Varias rutas, hasta 4 000 unidades al mes" />
          </label>
        </div>
      ))}
      {rows.length < 8 && (
        <Button size="sm" variant="secondary" className="w-fit rounded-full"
          onPress={() => setRows((x) => [...x, { key: "", name: "", monthly: "", units: "", team: "", setup: "", support: "0", blurb: "" }])}>
          <Plus className="h-3.5 w-3.5" /> Agregar plan
        </Button>
      )}
      <div className="grid grid-cols-2 gap-3 rounded-2xl bg-sb-surface-container-low p-3 sm:grid-cols-4">
        {num("Unidad de más", extra.extraUnit, (v) => setExtra({ ...extra, extraUnit: v }), "S/")}
        {num("Cuenta del equipo de más (al mes)", extra.extraTeam, (v) => setExtra({ ...extra, extraTeam: v }), "S/")}
        {num("Hora a medida", extra.hour, (v) => setExtra({ ...extra, hour: v }), "S/")}
        {num("Meses que se pagan en el anual", extra.annualMonths, (v) => setExtra({ ...extra, annualMonths: v }), "de 12")}
      </div>
    </Sheet>
  );
}
