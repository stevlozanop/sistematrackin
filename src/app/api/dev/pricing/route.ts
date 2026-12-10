import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { guard } from "@/lib/guard";
import { logDev } from "@/lib/platform";
import { cleanPricing, soles } from "@/lib/pricing";
import { loadPricing } from "@/lib/pricing-db";

/**
 * Consola The Iceberg Labs · Planes y precios de System Tracking.
 * GET  -> { pricing, saved, ready } (saved = ya hay precios guardados; ready = la base ya tiene dónde guardarlos)
 * POST { pricing } -> guarda los planes y precios. Las cuotas ya aplicadas a cada empresa no cambian solas.
 */
export async function GET() {
  const { err } = await guard(["dev"]);
  if (err) return err;
  return NextResponse.json(await loadPricing());
}

export async function POST(req: Request) {
  const { s, err } = await guard(["dev"]);
  if (err) return err;
  const b = await req.json().catch(() => ({}));
  const { pricing, error } = cleanPricing(b.pricing);
  if (!pricing) return NextResponse.json({ error }, { status: 400 });
  const { ready } = await loadPricing();
  if (!ready) return NextResponse.json({ error: "Falta actualizar la base para guardar los planes: corre «npm run db:esquema» y vuelve a intentar." }, { status: 409 });
  await query("UPDATE platform SET pricing = ?::jsonb WHERE id = 1", [JSON.stringify(pricing)]);
  await logDev(s.id, "Cambió los planes y precios", null, pricing.plans.map((p) => `${p.name} ${soles(p.monthly)}`).join(" · "));
  return NextResponse.json({ ok: true, pricing });
}
