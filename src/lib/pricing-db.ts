import { query } from "@/lib/db";
import { DEFAULT_PRICING, cleanPricing, type Pricing } from "@/lib/pricing";

/**
 * Los planes y precios guardados (platform.pricing). Si la columna todavía no existe en la base (falta correr el
 * esquema) o no hay nada guardado, se usan los precios por defecto.
 */
export async function loadPricing(): Promise<{ pricing: Pricing; saved: boolean; ready: boolean }> {
  try {
    const [row] = await query<{ pricing: unknown }>("SELECT pricing FROM platform WHERE id = 1");
    const raw = typeof row?.pricing === "string" ? JSON.parse(row.pricing) : row?.pricing;
    const ok = raw ? cleanPricing(raw).pricing : undefined;
    return { pricing: ok ?? DEFAULT_PRICING, saved: !!ok, ready: true };
  } catch {
    return { pricing: DEFAULT_PRICING, saved: false, ready: false };
  }
}
