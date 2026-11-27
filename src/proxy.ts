import { NextResponse, type NextRequest } from "next/server";
import { verifySession } from "@/lib/auth";

/**
 * Pantallas por tipo de cuenta (las APIs además validan el rol con guard()).
 * - dealer: su portal, su perfil, la confirmación de recepción y el detalle de sus entregas.
 * - viewer (solo lectura, Honda): ve todo menos las pantallas de administración y de encargados.
 */
const DEALER_PAGES = ["/portal", "/profile", "/recepcion", "/entregas", "/avisos"];
const VIEWER_BLOCKED = ["/admins", "/companies", "/settings", "/dealers", "/my", "/portal", "/licencia"];
const STAFF_BLOCKED = ["/portal"];
/** The Iceberg Labs (dev): solo la consola de la plataforma, las empresas y su perfil. La operación es de Leyva. */
const DEV_PAGES = ["/dev", "/companies", "/profile"];

const starts = (path: string, list: string[]) => list.some((p) => path === p || path.startsWith(p + "/"));

export async function proxy(req: NextRequest) {
  const s = await verifySession(req.cookies.get("session")?.value);
  if (!s) return NextResponse.next(); // sin sesión: cada página lo manda al login
  const path = req.nextUrl.pathname;
  const go = (to: string) => NextResponse.redirect(new URL(to, req.url));
  if (s.role === "dealer") return starts(path, DEALER_PAGES) ? NextResponse.next() : go("/portal/resumen");
  if (s.role === "dev") return starts(path, DEV_PAGES) ? NextResponse.next() : go("/dev");
  if (s.role === "viewer") return starts(path, VIEWER_BLOCKED) ? go("/board") : NextResponse.next();
  if (starts(path, STAFF_BLOCKED)) return go("/");
  if (s.role === "operator" && starts(path, ["/companies", "/clients", "/reports", "/licencia"])) return go("/"); // Empresas / consorcios: The Iceberg Labs y supervisores
  if (starts(path, ["/dev"])) return go("/"); // Consola The Iceberg Labs: solo dev
  return NextResponse.next();
}

export const config = {
  // Solo páginas: no las APIs, ni los archivos de Next, ni el login, ni los de la app instalable
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|sw.js|offline.html|icons/|login).*)"],
};
