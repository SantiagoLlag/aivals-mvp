// Política de acceso — funciones PURAS (sin Next ni Supabase) para poder probarlas con
// `pnpm test:auth`. La aplicación real vive en lib/auth/server.ts (páginas y rutas) y en
// middleware.ts (segunda capa).
//
// Modelo: dos audiencias.
//  - Candidato: entra SOLO por su link /test/<token> (y /api/test/<token>/...). El token es
//    la credencial; esas rutas nunca devuelven datos de otros candidatos ni reportes.
//  - Psicólogo (reclutador): todo lo demás. Requiere sesión de Supabase Auth Y que su correo
//    esté en RECRUITER_EMAILS. Sin lista => nadie entra (falla cerrado).

// Rutas que NO requieren sesión. Cualquier ruta que no esté aquí queda protegida.
// - /test/... y /api/test/...: flujo del candidato por token.
// - /login y /api/auth/...: entrar y salir.
// - /tour: presentación estática del proyecto (no lee datos).
const PUBLIC_PREFIXES = ["/test/", "/api/test/", "/api/auth/"];
const PUBLIC_EXACT = new Set(["/login", "/tour"]);

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

// RECRUITER_EMAILS="ana@despacho.mx, luis@despacho.mx" -> Set normalizado (minúsculas, sin espacios).
export function parseAllowlist(raw: string | undefined | null): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

// Autorización: hay usuario autenticado Y su correo está en la lista. Lista vacía => false.
export function isAuthorizedRecruiter(email: string | null | undefined, allowlist: Set<string>): boolean {
  if (!email || allowlist.size === 0) return false;
  return allowlist.has(email.trim().toLowerCase());
}

// Atajo SOLO para desarrollo local sin Supabase (store de archivo): `next dev` + AUTH_DEV_BYPASS=1.
// En cualquier build de producción (Vercel, `next start`) NODE_ENV es "production" y esto es false
// aunque alguien defina la variable.
export function devBypassActive(env: { NODE_ENV?: string; AUTH_DEV_BYPASS?: string }): boolean {
  return env.NODE_ENV === "development" && env.AUTH_DEV_BYPASS === "1";
}

// Destino tras el login: solo rutas internas (evita open redirect a otro dominio).
export function safeNextPath(next: string | null | undefined): string {
  if (!next || typeof next !== "string") return "/";
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next.startsWith("/login") || next.startsWith("/api/")) return "/";
  return next;
}
