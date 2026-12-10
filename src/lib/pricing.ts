/**
 * Cómo cobra The Iceberg Labs por System Tracking (planes, precios y cotizador).
 *
 * Modelo híbrido, el más usado por los sistemas de transporte (TMS):
 * 1. Implementación (pago único): puesta en marcha a medida, carga del Excel, rutas, plazos y capacitación.
 * 2. Suscripción mensual por plan, según el VOLUMEN (unidades facturadas al mes). Cada plan incluye cuentas del equipo
 *    de la empresa (supervisores y encargados).
 * 3. Las cuentas de sus clientes (consorcios y dealers) son GRATIS e ilimitadas.
 * 4. Excedentes: unidades por encima del plan y cuentas del equipo adicionales, con precio fijo.
 * 5. Pago anual: se pagan N meses y se usan 12.
 * Precios en soles, sin IGV (18 % en la factura).
 *
 * Los planes y precios se editan desde la consola dev (Licencias → Planes y precios) y se guardan en
 * platform.pricing. Si todavía no hay nada guardado, se usan los de DEFAULT_PRICING.
 */
export type Plan = {
  /** Clave interna del plan (no cambia aunque se le cambie el nombre) */
  key: string;
  /** Nombre del plan (es lo que se guarda en la licencia) */
  name: string;
  monthly: number; units: number; team: number; setup: number; support: number; blurb: string;
};
export type Pricing = { plans: Plan[]; extraUnit: number; extraTeam: number; hour: number; annualMonths: number };

export const DEFAULT_PRICING: Pricing = {
  plans: [
    { key: "base", name: "Base", monthly: 1200, units: 1000, team: 10, setup: 3500, support: 2, blurb: "Una ruta, hasta 1 000 unidades al mes" },
    { key: "profesional", name: "Profesional", monthly: 2400, units: 4000, team: 25, setup: 6500, support: 6, blurb: "Varias rutas, hasta 4 000 unidades al mes" },
    { key: "empresa", name: "Empresa", monthly: 4200, units: 10000, team: 60, setup: 12000, support: 15, blurb: "Operación grande, hasta 10 000 unidades al mes" },
  ],
  extraUnit: 0.5, extraTeam: 30, hour: 90, annualMonths: 10,
};
export const IGV = 0.18;

export type Usage = { unitsPerMonth: number; team: number; clients: number };
export type Quote = {
  plan: Plan; lines: { label: string; amount: number }[]; monthly: number; annual: number; setup: number;
  extraUnits: number; extraTeam: number; perUnit: number;
};

/** S/ 1,200 · S/ 0.50 · S/ 1,092.50 (céntimos solo cuando los hay, y siempre con dos cifras) */
export const soles = (n: number) => {
  const d = Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2;
  return `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
};

/** Cotización de un plan para este uso: cuota mensual (con excedentes), anual y costo por unidad */
export function quote(plan: Plan, u: Usage, pr: Pricing): Quote {
  const extraUnits = Math.max(0, Math.round(u.unitsPerMonth - plan.units));
  const extraTeam = Math.max(0, u.team - plan.team);
  const lines = [{ label: `Plan ${plan.name} (incluye ${plan.units.toLocaleString("es-PE")} unidades y ${plan.team} cuentas del equipo)`, amount: plan.monthly }];
  if (extraUnits) lines.push({ label: `${extraUnits.toLocaleString("es-PE")} unidades adicionales × ${soles(pr.extraUnit)}`, amount: extraUnits * pr.extraUnit });
  if (extraTeam) lines.push({ label: `${extraTeam} cuentas del equipo adicionales × ${soles(pr.extraTeam)}`, amount: extraTeam * pr.extraTeam });
  const monthly = Math.round(lines.reduce((t, l) => t + l.amount, 0));
  return {
    plan, lines, monthly, annual: monthly * pr.annualMonths, setup: plan.setup, extraUnits, extraTeam,
    perUnit: u.unitsPerMonth ? monthly / u.unitsPerMonth : 0,
  };
}

/** El plan que le sale más barato a la empresa con su uso real */
export const bestPlan = (u: Usage, pr: Pricing) => pr.plans.map((p) => quote(p, u, pr)).sort((a, b) => a.monthly - b.monthly)[0];

const num = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return v !== "" && v !== null && Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null;
};

/** Revisa lo que llega del editor (o de la base) y devuelve unos precios válidos, o el primer error encontrado */
export function cleanPricing(raw: unknown): { pricing?: Pricing; error?: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const list = Array.isArray(r.plans) ? r.plans : [];
  if (!list.length) return { error: "Agrega al menos un plan" };
  if (list.length > 8) return { error: "Máximo 8 planes" };
  const plans: Plan[] = [];
  for (const [i, x] of list.entries()) {
    const p = (x ?? {}) as Record<string, unknown>;
    const name = String(p.name ?? "").trim().slice(0, 30);
    if (!name) return { error: `El plan ${i + 1} no tiene nombre` };
    if (plans.some((o) => o.name.toLowerCase() === name.toLowerCase())) return { error: `Hay dos planes llamados «${name}»` };
    const monthly = num(p.monthly, 0, 1_000_000), units = num(p.units, 0, 10_000_000), team = num(p.team, 0, 10_000);
    const setup = num(p.setup, 0, 10_000_000), support = num(p.support, 0, 1000);
    if (monthly === null) return { error: `Precio mensual inválido en «${name}»` };
    if (units === null) return { error: `Unidades inválidas en «${name}»` };
    if (team === null) return { error: `Cuentas del equipo inválidas en «${name}»` };
    if (setup === null) return { error: `Implementación inválida en «${name}»` };
    if (support === null) return { error: `Horas de mejoras inválidas en «${name}»` };
    const key = String(p.key ?? "").trim().slice(0, 40) || `plan-${Date.now().toString(36)}-${i}`;
    plans.push({ key, name, monthly, units: Math.round(units), team: Math.round(team), setup, support, blurb: String(p.blurb ?? "").trim().slice(0, 120) });
  }
  const extraUnit = num(r.extraUnit, 0, 10_000), extraTeam = num(r.extraTeam, 0, 100_000), hour = num(r.hour, 0, 100_000), annualMonths = num(r.annualMonths, 1, 12);
  if (extraUnit === null) return { error: "Precio por unidad de más inválido" };
  if (extraTeam === null) return { error: "Precio por cuenta de más inválido" };
  if (hour === null) return { error: "Precio por hora inválido" };
  if (annualMonths === null) return { error: "Los meses que se pagan en el plan anual deben ser de 1 a 12" };
  return { pricing: { plans: plans.sort((a, b) => a.monthly - b.monthly), extraUnit, extraTeam, hour, annualMonths: Math.round(annualMonths) } };
}
