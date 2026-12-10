/**
 * Cómo cobra The Iceberg Labs por System Tracking (lista de precios y cotizador).
 *
 * Modelo híbrido, el más usado por los sistemas de transporte (TMS) y el más justo para este sistema:
 * 1. Implementación (pago único): puesta en marcha a medida, carga del Excel, configuración de rutas y plazos,
 *    y capacitación de cada encargado.
 * 2. Suscripción mensual por plan, según el VOLUMEN que mueve la empresa (unidades facturadas al mes), que es lo que
 *    le da valor y lo que más pesa en la base de datos y el servidor. Cada plan incluye un número de cuentas del
 *    equipo de la empresa (supervisores y encargados).
 * 3. Las cuentas de sus clientes (consorcios como Honda y sus dealers) son GRATIS e ilimitadas: cuantos más las usen,
 *    más vale el sistema para la empresa (doble check, avisos), así que no se castiga que se sumen.
 * 4. Excedentes: unidades por encima del plan y cuentas del equipo adicionales, con precio fijo.
 * 5. Pago anual: se pagan 10 meses y se usan 12 (2 meses de regalo).
 * Precios en soles, sin IGV (se suma 18 % en la factura). Son un punto de partida: se ajustan aquí.
 */
export type PlanId = "Base" | "Profesional" | "Empresa";
export type Plan = {
  id: PlanId; monthly: number; units: number; team: number; setup: number; support: number; blurb: string;
};

export const PLANS: Plan[] = [
  { id: "Base", monthly: 1200, units: 1000, team: 10, setup: 3500, support: 2, blurb: "Una ruta, hasta 1 000 unidades al mes" },
  { id: "Profesional", monthly: 2400, units: 4000, team: 25, setup: 6500, support: 6, blurb: "Varias rutas, hasta 4 000 unidades al mes" },
  { id: "Empresa", monthly: 4200, units: 10000, team: 60, setup: 12000, support: 15, blurb: "Operación grande, hasta 10 000 unidades al mes" },
];
/** Precio por unidad por encima de lo que incluye el plan */
export const EXTRA_UNIT = 0.5;
/** Precio mensual por cada cuenta del equipo por encima de lo que incluye el plan */
export const EXTRA_TEAM = 30;
/** Hora de desarrollo a medida fuera de lo incluido (mejoras, reportes nuevos) */
export const HOUR = 90;
/** Meses que se pagan en el plan anual (los otros son de regalo) */
export const ANNUAL_MONTHS = 10;
export const IGV = 0.18;

export type Usage = { unitsPerMonth: number; team: number; clients: number };
export type Quote = {
  plan: Plan; lines: { label: string; amount: number }[]; monthly: number; annual: number; setup: number;
  extraUnits: number; extraTeam: number; perUnit: number;
};

/** Cotización de un plan para este uso: cuota mensual (con excedentes), anual y costo por unidad */
export function quote(plan: Plan, u: Usage): Quote {
  const extraUnits = Math.max(0, Math.round(u.unitsPerMonth - plan.units));
  const extraTeam = Math.max(0, u.team - plan.team);
  const lines = [{ label: `Plan ${plan.id} (incluye ${plan.units.toLocaleString("es-PE")} unidades y ${plan.team} cuentas del equipo)`, amount: plan.monthly }];
  if (extraUnits) lines.push({ label: `${extraUnits.toLocaleString("es-PE")} unidades adicionales × S/ ${EXTRA_UNIT.toFixed(2)}`, amount: extraUnits * EXTRA_UNIT });
  if (extraTeam) lines.push({ label: `${extraTeam} cuentas del equipo adicionales × S/ ${EXTRA_TEAM}`, amount: extraTeam * EXTRA_TEAM });
  const monthly = Math.round(lines.reduce((t, l) => t + l.amount, 0));
  return {
    plan, lines, monthly, annual: monthly * ANNUAL_MONTHS, setup: plan.setup, extraUnits, extraTeam,
    perUnit: u.unitsPerMonth ? monthly / u.unitsPerMonth : 0,
  };
}

/** El plan que le sale más barato a la empresa con su uso real */
export const bestPlan = (u: Usage) => PLANS.map((p) => quote(p, u)).sort((a, b) => a.monthly - b.monthly)[0];
/** S/ 1,200 · S/ 0.50 · S/ 1,092.50 (céntimos solo cuando los hay, y siempre con dos cifras) */
export const soles = (n: number) => {
  const d = Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2;
  return `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
};
