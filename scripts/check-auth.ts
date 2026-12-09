// Verificación de la política de acceso (pnpm test:auth). Sin red ni Supabase:
//  1) funciones puras de lib/auth/policy.ts;
//  2) cobertura: TODA página y ruta fuera del flujo del candidato llama a la guardia
//     (si alguien agrega una ruta nueva sin requireRecruiter*, esto falla);
//  3) el flujo por token (/test, /api/test) no usa lecturas por id de proceso/candidato.
import { promises as fs } from "fs";
import path from "path";
import { devBypassActive, isAuthorizedRecruiter, isPublicPath, parseAllowlist, safeNextPath } from "../lib/auth/policy";
import { isVitrinaPath } from "../lib/vitrina/paths";

let ok = true;
const assert = (label: string, got: unknown, exp: unknown) => {
  const pass = JSON.stringify(got) === JSON.stringify(exp);
  if (!pass) ok = false;
  console.log(`  ${pass ? "✓" : "✗"} ${label}  got=${JSON.stringify(got)} exp=${JSON.stringify(exp)}`);
};

console.log("Política:");
// Lista de reclutadores
const list = parseAllowlist(" Ana@Despacho.mx, luis@despacho.mx ,, ");
assert("allowlist normaliza", [...list].sort(), ["ana@despacho.mx", "luis@despacho.mx"]);
assert("allowlist vacía", parseAllowlist(undefined).size, 0);
assert("correo en lista (mayúsculas)", isAuthorizedRecruiter("ANA@despacho.mx", list), true);
assert("correo fuera de lista", isAuthorizedRecruiter("otro@gmail.com", list), false);
assert("sin correo", isAuthorizedRecruiter(undefined, list), false);
assert("lista vacía => nadie (falla cerrado)", isAuthorizedRecruiter("ana@despacho.mx", new Set()), false);

// Bypass de desarrollo: solo `next dev` + AUTH_DEV_BYPASS=1
assert("bypass en dev con flag", devBypassActive({ NODE_ENV: "development", AUTH_DEV_BYPASS: "1" }), true);
assert("bypass en producción con flag => NO", devBypassActive({ NODE_ENV: "production", AUTH_DEV_BYPASS: "1" }), false);
assert("bypass en test con flag => NO", devBypassActive({ NODE_ENV: "test", AUTH_DEV_BYPASS: "1" }), false);
assert("bypass en dev sin flag => NO", devBypassActive({ NODE_ENV: "development" }), false);
assert("bypass con 'true' => NO (solo '1')", devBypassActive({ NODE_ENV: "development", AUTH_DEV_BYPASS: "true" }), false);

// Rutas públicas vs protegidas
const pub = ["/test/abc123", "/test/abc123/cv", "/api/test/abc123", "/api/test/abc123/voice/start", "/login", "/tour", "/api/auth/login", "/api/auth/logout"];
const priv = ["/", "/comparar", "/comparar/p1", "/proceso/new", "/proceso/p1", "/reporte/c1", "/api/processes", "/api/processes/p1/reference",
  "/api/reporte/c1", "/api/reporte/c1/cv", "/api/candidates/c1/reopen", "/api/import/linkedin", "/test", "/testx", "/api/testx", "/tour/x", "/login/x", "/api/auth"];
for (const p of pub) assert(`pública ${p}`, isPublicPath(p), true);
for (const p of priv) assert(`protegida ${p}`, isPublicPath(p), false);

// Redirect tras login: solo rutas internas
assert("next interno", safeNextPath("/reporte/c1?tour=1"), "/reporte/c1?tour=1");
assert("next externo //", safeNextPath("//evil.com"), "/");
assert("next externo /\\", safeNextPath("/\\evil.com"), "/");
assert("next absoluto", safeNextPath("https://evil.com"), "/");
assert("next /api", safeNextPath("/api/processes"), "/");
assert("next vacío", safeNextPath(undefined), "/");

// ---- Cobertura sobre el código real ----
async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (e.name === "page.tsx" || e.name === "route.ts") out.push(p);
  }
  return out;
}
// app/reporte/[id]/page.tsx -> /reporte/x ; app/api/processes/route.ts -> /api/processes
function urlOf(file: string): string {
  const rel = path.relative("app", path.dirname(file)).split(path.sep).filter((s) => s && !/^\(.*\)$/.test(s));
  return "/" + rel.map((s) => (s.startsWith("[") ? "x" : s)).join("/");
}

async function coverage() {
  console.log("\nCobertura (cada página/ruta protegida llama a la guardia):");
  const files = (await walk("app")).sort();
  for (const f of files) {
    const src = await fs.readFile(f, "utf-8");
    const url = urlOf(f);
    // Vitrina de servicios (FF_VITRINA): pública por diseño. A cambio, no puede tocar el store
    // (solo lee los fixtures sintéticos) y sus rutas /api llevan guardia de demo y de clave.
    if (isVitrinaPath(url)) {
      const leaks = ["@/lib/store", "getCandidate(", "getProcess(", "listProcesses("].filter((fn) => src.includes(fn));
      assert(`vitrina ${f} sin acceso al store`, leaks, []);
      if (f.endsWith("route.ts")) {
        const handlers = (src.match(/export async function (GET|POST|PUT|PATCH|DELETE)\(/g) ?? []).length;
        const guards = (src.match(/const demo = rejectInDemo\(\);[^\n]*\n\s*if \(demo\) return demo;\n[^\n]*\n\s*if \(!vozKeyOk\(/g) ?? []).length;
        assert(`vitrina ${f} exige clave (${handlers} handler/s)`, handlers > 0 && guards === handlers, true);
      }
      continue;
    }
    if (isPublicPath(url)) {
      // El flujo por token no debe leer por id interno (eso es del panel).
      if (url.startsWith("/test/") || url.startsWith("/api/test/")) {
        const leaks = ["getCandidate(", "getProcess(", "listProcesses("].filter((fn) => src.includes(fn));
        assert(`token ${f} sin lecturas por id`, leaks, []);
      }
      continue;
    }
    if (f.endsWith("page.tsx")) {
      assert(`página ${f}`, /await requireRecruiterPage\(/.test(src), true);
    } else {
      const handlers = (src.match(/export async function (GET|POST|PUT|PATCH|DELETE)\(/g) ?? []).length;
      const guards = (src.match(/const denied = await requireRecruiterApi\(\);\s*\n\s*if \(denied\) return denied;/g) ?? []).length;
      assert(`ruta ${f} (${handlers} handler/s)`, handlers > 0 && guards === handlers, true);
    }
  }
}

coverage().then(() => {
  console.log(ok ? "\n✅ AUTH OK" : "\n❌ FALLÓ");
  process.exit(ok ? 0 : 1);
});
