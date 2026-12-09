// Verificación de la demo pública (pnpm test:demo). Sin red: cualquier intento de conexión
// TCP o fetch cuenta como falla. Corre en tres fases, cada una en su propio proceso porque el
// store se elige al importar:
//
//  1) estática  — política pura (demoModeActive, demoPublicUrl), fixtures (regenerables,
//                 sintéticos, completos) y cobertura: cada handler de /api empieza con su guardia.
//  2) demo      — DEMO_MODE=1 CON variables falsas de Supabase, IA y ElevenLabs definidas:
//                 el store es el de fixtures, Supabase/IA/voz no se pueden usar, y TODOS los
//                 handlers de TODAS las rutas de app/api (descubiertas del disco, no de una
//                 lista) responden 403. Una ruta nueva sin guardia hace fallar esta fase.
//  3) sin demo  — sin DEMO_MODE ni Supabase: las rutas del panel siguen en 401 y el middleware
//                 sigue mandando a /login (comportamiento de require-recruiter-auth).
import { promises as fs } from "fs";
import path from "path";
import net from "net";
import { spawnSync } from "child_process";

const ROOT = path.join(__dirname, "..");
let ok = true;
const assert = (label: string, got: unknown, exp: unknown) => {
  const pass = JSON.stringify(got) === JSON.stringify(exp);
  if (!pass) ok = false;
  console.log(`  ${pass ? "✓" : "✗"} ${label}  got=${JSON.stringify(got)} exp=${JSON.stringify(exp)}`);
};

// ---------------------------------------------------------------- red bloqueada
const netAttempts: string[] = [];
function blockNetwork() {
  const origConnect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
    netAttempts.push(JSON.stringify(args[0]));
    process.nextTick(() => this.destroy(new Error("test:demo: red bloqueada")));
    return this;
  } as typeof origConnect;
  globalThis.fetch = (async (input: unknown) => {
    netAttempts.push(`fetch ${String(input)}`);
    throw new Error("test:demo: red bloqueada");
  }) as typeof fetch;
}

// ---------------------------------------------------------------- utilidades
async function walk(dir: string, name: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p, name)));
    else if (e.name === name) out.push(p);
  }
  return out.sort();
}
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
const rel = (f: string) => path.relative(ROOT, f);

async function routeFiles() {
  return walk(path.join(ROOT, "app", "api"), "route.ts");
}

// ================================================================ fase 1: estática
async function phaseStatic() {
  const { demoModeActive, demoPublicUrl } = await import("../lib/demo/mode");
  console.log("Política del modo demo:");
  assert("DEMO_MODE=1 => activo", demoModeActive({ DEMO_MODE: "1" }), true);
  for (const v of [undefined, "", "0", "true", "yes", "on", " 1", "1 ", "01"]) {
    assert(`DEMO_MODE=${JSON.stringify(v)} => apagado`, demoModeActive({ DEMO_MODE: v }), false);
  }
  assert("sin variable => apagado", demoModeActive({}), false);
  assert("DEMO_PUBLIC_URL https", demoPublicUrl("https://demo.example.com/x?y=1"), "https://demo.example.com");
  assert("DEMO_PUBLIC_URL http => ignorada", demoPublicUrl("http://demo.example.com"), null);
  assert("DEMO_PUBLIC_URL javascript: => ignorada", demoPublicUrl("javascript:alert(1)"), null);
  assert("DEMO_PUBLIC_URL con credenciales => ignorada", demoPublicUrl("https://u:p@demo.example.com"), null);
  assert("DEMO_PUBLIC_URL vacía", demoPublicUrl(""), null);

  console.log("\nFixtures sintéticos (lib/demo/fixtures.json):");
  const { serializeFixtures, FIXTURES_PATH } = await import("./build-demo-fixtures");
  const committed = await fs.readFile(FIXTURES_PATH, "utf-8");
  assert("el archivo versionado = lo que genera scripts/build-demo-fixtures.ts", committed === serializeFixtures(), true);
  const db = JSON.parse(committed) as import("../lib/types").DB & { _aviso?: string };
  assert("trae aviso de datos sintéticos", /SINTÉTICOS/.test(db._aviso ?? ""), true);
  const golden = JSON.parse(await fs.readFile(path.join(ROOT, "lib/human/data/goldenCase.json"), "utf-8"));
  const cands = db.processes.flatMap((p) => p.candidates);
  for (const c of cands.filter((c) => c.input)) {
    const same = (["disc", "valores", "pensante"] as const).filter((k) => JSON.stringify(c.input![k]) === JSON.stringify(golden.input[k]));
    assert(`${c.id}: respuestas HUMAN no copiadas del caso de validación`, same, []);
  }
  const text = JSON.stringify(db);
  const emails = [...new Set(text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) ?? [])];
  assert("todos los correos son @example.com (dominio reservado)", emails.filter((e) => !e.endsWith("@example.com")), []);
  assert("todos los ids empiezan con demo-", [...db.processes.map((p) => p.id), ...cands.map((c) => c.id)].filter((id) => !id.startsWith("demo-")), []);
  assert("todos los tokens son demo-sin-acceso-*", cands.map((c) => c.token).filter((t) => !t.startsWith("demo-sin-acceso-")), []);
  assert("procesos marcados como ficticios", db.processes.every((p) => /ficticia|ficticio/i.test(p.name) && /ficticia|ficticio/i.test(p.empresaText)), true);
  const { scoreHuman } = await import("../lib/human/motor");
  assert("puntajes HUMAN = motor real sobre las respuestas", cands.filter((c) => c.input).every((c) => JSON.stringify(scoreHuman(c.input!)) === JSON.stringify(c.result)), true);
  const { DEMO_FEATURED_CANDIDATE_ID } = await import("../lib/demo/ids");
  const featured = cands.find((c) => c.id === DEMO_FEATURED_CANDIDATE_ID);
  assert("candidato destacado con HUMAN, Big Five, CV integrado, AC, voz e interpretación",
    !!(featured?.result && featured.bigFive && featured.cv?.integrated && featured.acResult?.calificacion && featured.voiceResult?.calificacion && featured.dosReport), true);
  const { triangular } = await import("../lib/insights/triangulation");
  assert("triangulación del destacado con 3 métodos escalables", featured ? triangular(featured).escalables.length : 0, 3);
  const { compareCandidates } = await import("../lib/compare/score");
  const p1 = db.processes.find((p) => p.candidates.some((c) => c.id === DEMO_FEATURED_CANDIDATE_ID))!;
  assert("comparación con >= 3 candidatos con datos", compareCandidates(p1).filter((r) => r.completeness > 0).length >= 3, true);

  console.log("\nCobertura estática (cada handler de /api empieza con su guardia):");
  const recruiterGuard = /^\s*const denied = await requireRecruiterApi\(\);\s*\n\s*if \(denied\) return denied;/;
  const demoGuard = /^\s*const demo = rejectInDemo\(\);[^\n]*\n\s*if \(demo\) return demo;/;
  for (const f of await routeFiles()) {
    const src = await fs.readFile(f, "utf-8");
    const bodies = [...src.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\([^\n]*\{\n/g)].map((m) => src.slice(m.index! + m[0].length));
    const guarded = bodies.filter((b) => recruiterGuard.test(b) || demoGuard.test(b)).length;
    assert(`${rel(f)} (${bodies.length} handler/s)`, bodies.length > 0 && guarded === bodies.length, true);
  }
  const layout = await fs.readFile(path.join(ROOT, "app/test/[token]/layout.tsx"), "utf-8");
  assert("app/test/[token]/layout.tsx cierra el flujo del candidato en la demo", /if \(!isDemoMode\(\)\) return <>\{children\}<\/>;/.test(layout), true);
}

// ================================================================ fase 2: DEMO_MODE=1
async function phaseDemo() {
  blockNetwork();
  console.log(`DEMO_MODE=${process.env.DEMO_MODE} · Supabase falso: ${process.env.NEXT_PUBLIC_SUPABASE_URL} · IA/voz con claves falsas`);

  const store = await import("../lib/store");
  const { DemoReadOnlyError } = await import("../lib/demo/mode");
  console.log("\nStore:");
  assert("backend = demo aunque haya service role", store.backend, "demo");
  const procs = await store.listProcesses();
  assert("lee los procesos sintéticos", procs.map((p) => p.id).sort(), ["demo-proc-atencion", "demo-proc-ventas"]);
  assert("ningún token abre el flujo del candidato", await store.getCandidateByToken("demo-sin-acceso-01"), undefined);
  const writes: [string, () => Promise<unknown>][] = [
    ["createProcess", () => store.createProcess({ name: "x", puestoText: "", empresaText: "" })],
    ["saveReference", () => store.saveReference("demo-proc-ventas", { source: "none" })],
    ["reopenCandidate", () => store.reopenCandidate("demo-cand-valeria", ["human"])],
    ["clearReopened", () => store.clearReopened("demo-cand-valeria", "human")],
    ["addCandidate", () => store.addCandidate("demo-proc-ventas", "x")],
    ["saveResult", () => store.saveResult("demo-cand-valeria", {} as never, {} as never)],
    ["saveDosReport", () => store.saveDosReport("demo-cand-valeria", {} as never)],
    ["saveAcBlueprint", () => store.saveAcBlueprint("demo-proc-ventas", {} as never)],
    ["saveAcResult", () => store.saveAcResult("demo-cand-valeria", {} as never)],
    ["saveCv", () => store.saveCv("demo-cand-valeria", {} as never)],
    ["saveVoiceBlueprint", () => store.saveVoiceBlueprint("demo-proc-ventas", {} as never)],
    ["saveVoiceResult", () => store.saveVoiceResult("demo-cand-valeria", {} as never)],
    ["saveBigFive", () => store.saveBigFive("demo-cand-valeria", {}, {} as never)],
    ["saveProcessTests", () => store.saveProcessTests("demo-proc-ventas", {})],
  ];
  for (const [name, fn] of writes) {
    const err = await fn().then(() => null, (e) => e);
    assert(`store.${name} rechaza (solo lectura)`, err instanceof DemoReadOnlyError, true);
  }
  const before = (await store.getCandidate("demo-cand-valeria"))!;
  before.candidate.name = "mutado";
  assert("las lecturas son copias (no alteran los fixtures)", (await store.getCandidate("demo-cand-valeria"))!.candidate.name, "Valeria Muestra Ríos");

  console.log("\nSupabase, IA y voz inalcanzables:");
  const supa = await import("../lib/store/supabase");
  const supaErr = await supa.listProcesses().then(() => null, (e) => e);
  assert("store de Supabase llamado directo => DemoReadOnlyError antes de crear el cliente", supaErr instanceof DemoReadOnlyError, true);
  const ai = await import("../lib/ai");
  assert("aiEnabled() = false con clave definida", ai.aiEnabled(), false);
  const askErr = await ai.ask("s", "u").then(() => null, (e) => e);
  assert("ask() directo => DemoReadOnlyError", askErr instanceof DemoReadOnlyError, true);
  const el = await import("../lib/voice/elevenlabs");
  assert("voiceEnabled() = false con clave definida", el.voiceEnabled(), false);
  assert("getSignedUrl() => DemoReadOnlyError", (await el.getSignedUrl().then(() => null, (e) => e)) instanceof DemoReadOnlyError, true);
  assert("getTranscript() => DemoReadOnlyError", (await el.getTranscript("x").then(() => null, (e) => e)) instanceof DemoReadOnlyError, true);
  const li = await import("../lib/import/linkedin");
  assert("importLinkedInJob() => DemoReadOnlyError",
    (await li.importLinkedInJob("https://www.linkedin.com/jobs/view/1234567").then(() => null, (e) => e)) instanceof DemoReadOnlyError, true);
  const auth = await import("../lib/auth/server");
  assert("authConfigured() = false (no hay login en la demo)", auth.authConfigured(), false);
  assert("supabaseAuthClient() => DemoReadOnlyError", (() => { try { auth.supabaseAuthClient(); return null; } catch (e) { return e; } })() instanceof DemoReadOnlyError, true);
  // requireRecruiterPage no lee cookies en la demo (fuera de una petición, cookies() lanzaría).
  assert("requireRecruiterPage() deja leer sin sesión", (await auth.requireRecruiterPage("/")).id, "demo");

  console.log("\nTodas las rutas de app/api (descubiertas del disco) responden 403 en la demo:");
  const params = { id: "demo-cand-valeria", token: "demo-sin-acceso-01" };
  for (const f of await routeFiles()) {
    const mod = (await import(f)) as Record<string, unknown>;
    const handlers = METHODS.filter((m) => typeof mod[m] === "function");
    assert(`${rel(f)} exporta handlers`, handlers.length > 0, true);
    for (const m of handlers) {
      const req = new Request("http://localhost/x", {
        method: m,
        headers: { "Content-Type": "application/json" },
        body: m === "GET" || m === "DELETE" ? undefined : JSON.stringify({ name: "x", url: "https://www.linkedin.com/jobs/view/1234567", verticals: ["human"], conversationId: "c" }),
      });
      let status: number | string;
      let demoFlag: unknown;
      try {
        const res = (await (mod[m] as (r: Request, c: unknown) => Promise<Response>)(req, { params })) as Response;
        status = res.status;
        demoFlag = (await res.json().catch(() => ({}))).demo;
      } catch (e) {
        status = `lanzó: ${(e as Error).message}`;
      }
      assert(`${m} ${rel(f)}`, [status, demoFlag], [403, true]);
    }
  }

  console.log("\nMiddleware (segunda capa):");
  const { NextRequest } = await import("next/server");
  const { middleware } = await import("../middleware");
  for (const p of ["/api/processes", "/api/test/demo-sin-acceso-01/voice/start", "/api/auth/login"]) {
    assert(`POST ${p} => 403`, (await middleware(new NextRequest(`http://localhost${p}`, { method: "POST" }))).status, 403);
  }
  for (const p of ["/", "/reporte/demo-cand-valeria", "/proceso/demo-proc-ventas", "/comparar/demo-proc-ventas"]) {
    const res = await middleware(new NextRequest(`http://localhost${p}`));
    assert(`GET ${p} => pasa sin sesión`, [res.status, res.headers.get("x-middleware-next")], [200, "1"]);
  }

  console.log("\nRed:");
  assert("cero intentos de conexión (Supabase, IA, ElevenLabs, LinkedIn)", netAttempts, []);
}

// ================================================================ fase 3: sin DEMO_MODE
async function phaseOff() {
  blockNetwork();
  console.log("Sin DEMO_MODE ni Supabase (comportamiento de require-recruiter-auth):");
  const store = await import("../lib/store");
  assert("backend != demo", store.backend === "demo", false);
  const auth = await import("../lib/auth/server");
  assert("requireRecruiterApi() => 401", (await auth.requireRecruiterApi())?.status, 401);
  assert("rejectInDemo() => null", auth.rejectInDemo(), null);
  for (const f of await routeFiles()) {
    if (f.includes(`${path.sep}api${path.sep}vitrina${path.sep}`)) {
      // Vitrina: pública pero con clave. Sin VITRINA_VOZ_KEY (o sin presentarla) responde 403 sin salir a la red.
      const mod = (await import(f)) as Record<string, unknown>;
      for (const m of METHODS.filter((m) => typeof mod[m] === "function")) {
        const res = (await (mod[m] as (r: Request) => Promise<Response>)(
          new Request("http://localhost/x", { method: m, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ k: "cualquiera", conversationId: "conv_123456" }) })
        )) as Response;
        assert(`${m} ${rel(f)} sin clave configurada => 403`, res.status, 403);
      }
    } else if (!f.includes(`${path.sep}api${path.sep}test${path.sep}`) && !f.includes(`${path.sep}api${path.sep}auth${path.sep}`)) {
      const mod = (await import(f)) as Record<string, unknown>;
      for (const m of METHODS.filter((m) => typeof mod[m] === "function")) {
        const res = (await (mod[m] as (r: Request, c: unknown) => Promise<Response>)(
          new Request("http://localhost/x", { method: m, body: m === "GET" ? undefined : "{}" }),
          { params: { id: "x" } }
        )) as Response;
        assert(`${m} ${rel(f)} => 401`, res.status, 401);
      }
    }
  }
  const { NextRequest } = await import("next/server");
  const { middleware } = await import("../middleware");
  assert("middleware POST /api/processes => 401", (await middleware(new NextRequest("http://localhost/api/processes", { method: "POST" }))).status, 401);
  const r = await middleware(new NextRequest("http://localhost/reporte/c1"));
  assert("middleware GET /reporte/c1 => 307 a /login", [r.status, new URL(r.headers.get("location") ?? "http://x/").pathname], [307, "/login"]);
  const t = await middleware(new NextRequest("http://localhost/api/test/abc"));
  assert("middleware /api/test/abc => pasa (flujo del candidato)", t.headers.get("x-middleware-next"), "1");
  assert("cero intentos de conexión", netAttempts, []);
}

// ================================================================ orquestación
function runChild(phase: string, env: NodeJS.ProcessEnv): boolean {
  const res = spawnSync(process.execPath, [...process.execArgv, __filename, `--phase=${phase}`], { env, stdio: "inherit", cwd: ROOT });
  return res.status === 0;
}

async function main() {
  const phase = process.argv.find((a) => a.startsWith("--phase="))?.slice(8);
  if (phase === "demo") await phaseDemo();
  else if (phase === "off") await phaseOff();
  else {
    await phaseStatic();
    const clean: NodeJS.ProcessEnv = { ...process.env };
    for (const k of Object.keys(clean)) {
      if (/^(DEMO_MODE|DEMO_PUBLIC_URL|AUTH_DEV_BYPASS|RECRUITER_EMAILS|ANTHROPIC_|ELEVENLABS_|NEXT_PUBLIC_SUPABASE_|SUPABASE_)/.test(k)) delete clean[k];
    }
    console.log("\n──────── fase demo (proceso aparte) ────────");
    const demoOk = runChild("demo", {
      ...clean,
      DEMO_MODE: "1",
      // Credenciales FALSAS a un puerto local cerrado: si algo intentara usarlas, la red bloqueada lo registraría.
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:59999",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "falsa-anon",
      SUPABASE_SERVICE_ROLE_KEY: "falsa-service-role",
      RECRUITER_EMAILS: "alguien@example.com",
      ANTHROPIC_API_KEY: "falsa",
      ELEVENLABS_API_KEY: "falsa",
      ELEVENLABS_AGENT_ID: "falso",
    });
    console.log("\n──────── fase sin demo (proceso aparte) ────────");
    const offOk = runChild("off", { ...clean, NODE_ENV: "production" });
    ok = ok && demoOk && offOk;
  }
  console.log(ok ? `\n✅ DEMO OK${phase ? ` (${phase})` : ""}` : `\n❌ FALLÓ${phase ? ` (${phase})` : ""}`);
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
