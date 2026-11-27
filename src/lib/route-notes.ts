/**
 * Avisos de ruta: lo que el conductor informa durante el tránsito (por qué se demora y cuántos días),
 * para que la empresa, el consorcio y el cliente lo sepan sin llamar.
 */
export const ROUTE_NOTE_KINDS = [
  { id: "falla", label: "Falla mecánica" },
  { id: "llanta", label: "Llanta pinchada" },
  { id: "huaico", label: "Huaico o vía bloqueada" },
  { id: "clima", label: "Lluvia o mal clima" },
  { id: "control", label: "Tráfico o control en la vía" },
  { id: "otro", label: "Otro motivo" },
] as const;

export type RouteNoteKind = (typeof ROUTE_NOTE_KINDS)[number]["id"];
export const isRouteNoteKind = (v: unknown): v is RouteNoteKind => ROUTE_NOTE_KINDS.some((k) => k.id === v);
export const routeNoteLabel = (id: string) => ROUTE_NOTE_KINDS.find((k) => k.id === id)?.label ?? "Aviso de ruta";

/** Hasta cuántos días de demora puede estimar el conductor */
export const MAX_DELAY_DAYS = 10;

export type RouteNote = {
  id: number; trip: number; site: "PCL" | "YUR"; kind: string; note: string | null; delay_days: number; created_at: string;
  driver: string; plate: string | null; author: string | null; dealers: string | null; districts: string | null;
  pending: number; est: string | null; eta: string | null;
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Llegada aproximada después del aviso: la fecha estimada del viaje (o el día del aviso, si ya pasó)
 * más los días de demora que informó el conductor.
 */
export function etaAfter(est: string | null, reportedAt: string, delayDays: number) {
  const reported = String(reportedAt).slice(0, 10);
  const base = est && String(est).slice(0, 10) > reported ? String(est).slice(0, 10) : reported;
  const d = new Date(`${base}T12:00:00`);
  d.setDate(d.getDate() + Math.max(0, delayDays));
  return iso(d);
}
