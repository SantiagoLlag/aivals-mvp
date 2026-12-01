// Verificación de los límites de gasto (pnpm test:spend). Sin red real: el LLM es un servidor
// HTTP local (ANTHROPIC_BASE_URL) y ElevenLabs/Supabase se interceptan en fetch; cualquier otra
// salida a la red hace fallar la prueba.
//  1) funciones puras de lib/spend/policy.ts;
//  2) cobertura sobre el código real: toda función que gasta (LLM / ElevenLabs / import externo)
//     está registrada aquí, y todo handler que la llama pasa por el presupuesto o los topes
//     (si alguien agrega una ruta o función que gasta sin ellos, esto falla);
//  3) comportamiento: se llaman los handlers reales con el store de archivo en un directorio
//     temporal y se cuentan las llamadas a los proveedores simulados;
//  4) el compare-and-swap del store de Supabase contra un PostgREST simulado (forma de la petición
//     y reintento; la semántica real de Postgres no se prueba aquí).
import { promises as fs } from "fs";
import http from "http";
import os from "os";
import path from "path";
import {
  LIMITS, REOPEN_RESETS, SPEND_KINDS, blockedVerticals, claimLedger, isPdfMagic, processPromptText, releaseLedger,
  resetLedger, spendLimit, validConversationId, validateAcCapture, validateProcessInput, type SpendLedger,
} from "../lib/spend/policy";

const ROOT = process.cwd();
let ok = true;
const assert = (label: string, got: unknown, exp: unknown) => {
  const pass = JSON.stringify(got) === JSON.stringify(exp);
  if (!pass) ok = false;
  console.log(`  ${pass ? "✓" : "✗"} ${label}  got=${JSON.stringify(got)} exp=${JSON.stringify(exp)}`);
};

// ----------------------------------------------------------------- 1) Política
function policy() {
  console.log("Política:");
  assert("límite cv = 1", spendLimit("cv", {}), 1);
  assert("límite voiceStart default = 3", spendLimit("voiceStart", {}), 3);
  assert("VOICE_START_LIMIT=5", spendLimit("voiceStart", { VOICE_START_LIMIT: "5" }), 5);
  assert("VOICE_START_LIMIT=0 => default", spendLimit("voiceStart", { VOICE_START_LIMIT: "0" }), 3);
  assert("VOICE_START_LIMIT=999 => default", spendLimit("voiceStart", { VOICE_START_LIMIT: "999" }), 3);
  assert("VOICE_START_LIMIT=abc => default", spendLimit("voiceStart", { VOICE_START_LIMIT: "abc" }), 3);

  const a = claimLedger(undefined, "cv", 1);
  assert("claim desde vacío", a, { v: 1, cv: 1 });
  assert("claim agotado => null", claimLedger(a, "cv", 1), null);
  const b = claimLedger(a, "voiceStart", 3)!;
  assert("claim otra clase no toca cv", [b.cv, b.voiceStart, b.v], [1, 1, 2]);
  assert("release", releaseLedger(b, "voiceStart"), { v: 3, cv: 1, voiceStart: 0 });
  assert("release sin uso => null", releaseLedger(a, "ac"), null);
  assert("reset cv", resetLedger(b, REOPEN_RESETS.cv), { v: 3, voiceStart: 1 });
  assert("reset sin uso => null", resetLedger(b, REOPEN_RESETS.ac), null);
  assert("reabrir voz resetea las dos de voz", REOPEN_RESETS.voz, ["voiceScore", "voiceStart"]);

  const full: SpendLedger = { v: 3, voiceStart: 3 };
  assert("bloqueada: voz sin resultado y sin intentos", blockedVerticals({ spend: full }, {}), ["voz"]);
  assert("no bloqueada si hay resultado", blockedVerticals({ spend: full, voiceResult: {} }, {}), []);
  assert("bloqueada: cv reservado sin CV guardado", blockedVerticals({ spend: { v: 1, cv: 1 } }, {}), ["cv"]);

  const enc = new TextEncoder();
  assert("magic %PDF-", isPdfMagic(enc.encode("%PDF-1.4\n...")), true);
  assert("magic tras basura inicial", isPdfMagic(enc.encode("xx\n%PDF-1.7")), true);
  assert("no PDF (PNG)", isPdfMagic(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), false);
  assert("conversationId válido", validConversationId("conv_01abcDEF-9"), true);
  assert("conversationId con ruta", validConversationId("../v1/user"), false);
  assert("conversationId largo", validConversationId("a".repeat(129)), false);
  assert("conversationId no string", validConversationId(42), false);

  const bp = { charola: { items: [{ id: "i1" }] }, sjt: { escenarios: [{ id: "s1" }] } };
  const good = { charola: [{ itemId: "i1", accion: "Delegar", rationale: "porque sí" }], sjt: [{ scenarioId: "s1", respuesta: "ok" }] };
  assert("AC válido", validateAcCapture(good, bp).ok, true);
  assert("AC id ajeno", validateAcCapture({ ...good, charola: [{ itemId: "zz", accion: "", rationale: "" }] }, bp).ok, false);
  assert("AC duplicado", validateAcCapture({ ...good, sjt: [good.sjt[0], good.sjt[0]] }, bp).ok, false);
  assert("AC texto largo", validateAcCapture({ ...good, sjt: [{ scenarioId: "s1", respuesta: "x".repeat(LIMITS.acTextChars + 1) }] }, bp).ok, false);
  assert("AC demasiadas", validateAcCapture({ ...good, sjt: Array(LIMITS.acMaxResponses + 1).fill(good.sjt[0]) }, bp).ok, false);
  assert("AC no objeto", validateAcCapture([1, 2], bp).ok, false);
  assert("proceso válido", validateProcessInput({ name: "x", puestoText: "p" }).ok, true);
  assert("proceso puesto largo", validateProcessInput({ name: "x", puestoText: "p".repeat(LIMITS.puestoChars + 1) }).ok, false);
  assert("proceso sin nombre", validateProcessInput({ puestoText: "p" }).ok, false);
  assert("texto de prompt recortado", processPromptText({ puestoText: "p".repeat(LIMITS.puestoChars + 50) }).puesto.length, LIMITS.puestoChars);
}

// ----------------------------------------------------------------- 2) Cobertura estática
// Toda función exportada que gasta. Si aparece una nueva sin registrarla aquí, falla.
const SPENDERS = [
  "ask", "evaluadorUno", "evaluadorDos", // lib/ai.ts (LLM)
  "evaluateCvIsolated", "evaluateCvWithHuman", // lib/cv/ai.ts (LLM)
  "generateAcBlueprint", "scoreAc", // lib/ac/ai.ts (LLM)
  "generateVoiceBlueprint", "scoreVoice", // lib/voice/ai.ts (LLM)
  "getSignedUrl", "getTranscript", // lib/voice/elevenlabs.ts (ElevenLabs)
  "importLinkedInJob", // lib/import/linkedin.ts (fetch externo)
].sort();
// Las que reciben el texto libre del proceso (puesto/empresa) deben recibirlo con tope.
const TAKES_PROCESS_TEXT = ["evaluadorUno", "generateAcBlueprint", "generateVoiceBlueprint", "evaluateCvIsolated"];
const RAW_BODY = /\breq\.(json|formData|text|arrayBuffer|blob)\(|\breq\.body\b/;

async function walk(dir: string, filter: (f: string) => boolean): Promise<string[]> {
  const out: string[] = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p, filter)));
    else if (filter(p)) out.push(p);
  }
  return out;
}
const callRe = (names: string[]) => new RegExp(`(?<![\\w.])(${names.join("|")})\\(`, "g");

// Divide una ruta en sus handlers exportados (GET/POST/...): cada uno se revisa por separado.
function handlers(src: string): { method: string; body: string }[] {
  const re = /export async function (GET|POST|PUT|PATCH|DELETE)\(/g;
  const starts: { method: string; at: number }[] = [];
  for (let m; (m = re.exec(src)); ) starts.push({ method: m[1], at: m.index });
  return starts.map((s, i) => ({ method: s.method, body: src.slice(s.at, starts[i + 1]?.at ?? src.length) }));
}

async function coverage() {
  console.log("\nCobertura (registro de funciones que gastan):");
  const libFiles = await walk("lib", (f) => f.endsWith(".ts") && !f.startsWith(path.join("lib", "store")));
  const found = new Set<string>();
  for (const f of libFiles) {
    const src = await fs.readFile(f, "utf-8");
    // Archivo "proveedor": llama al LLM (ask/SDK) o sale a la red (fetch).
    if (!/(?<![\w.])ask\(|\bfetch\(|@anthropic-ai\/sdk/.test(src)) continue;
    for (const m of src.matchAll(/export async function (\w+)\(/g)) found.add(m[1]);
  }
  assert("funciones que gastan == registro", [...found].sort(), SPENDERS);
  for (const f of await walk(".", (f) => /\.(ts|tsx)$/.test(f) && !f.includes("node_modules") && !f.startsWith(".next") && !f.startsWith("scripts"))) {
    const src = await fs.readFile(f, "utf-8");
    if (src.includes("@anthropic-ai/sdk")) assert(`SDK del LLM solo en lib/ai.ts: ${f}`, f, path.join("lib", "ai.ts"));
    if (src.includes("api.elevenlabs.io")) assert(`API de ElevenLabs solo en lib/voice/elevenlabs.ts: ${f}`, f, path.join("lib", "voice", "elevenlabs.ts"));
  }

  console.log("\nCobertura (cada handler que gasta pasa por presupuesto/topes):");
  const appFiles = await walk("app", (f) => /\.(ts|tsx)$/.test(f));
  let spendingHandlers = 0;
  for (const f of appFiles.sort()) {
    const src = await fs.readFile(f, "utf-8");
    if (!f.endsWith("route.ts")) {
      // Páginas y componentes no pueden gastar: no tienen dónde aplicar presupuesto ni topes.
      const calls = [...src.matchAll(callRe(SPENDERS))].map((m) => m[1]);
      if (calls.length) assert(`${f} no llama funciones que gastan`, calls, []);
      continue;
    }
    const isToken = f.startsWith(path.join("app", "api", "test") + path.sep);
    for (const h of handlers(src)) {
      const calls = [...h.body.matchAll(callRe(SPENDERS))];
      if (!calls.length) continue;
      spendingHandlers++;
      const first = calls[0].index!;
      const tag = `${h.method} ${f}`;
      assert(`${tag}: body solo con lector con tope`, RAW_BODY.test(h.body), false);
      if (isToken) {
        const claim = /const (\w+) = await claimSpend\(candidate\.id, "(\w+)"\);\s*\n\s*if \(\1\) return \1;/.exec(h.body);
        assert(`${tag}: reserva presupuesto (claimSpend)`, !!claim, true);
        if (claim) {
          assert(`${tag}: reserva ANTES del proveedor`, claim.index < first, true);
          assert(`${tag}: clase de presupuesto válida`, SPEND_KINDS.includes(claim[2] as never), true);
        }
      } else {
        const guard = /const denied = await requireRecruiterApi\(\);\s*\n\s*if \(denied\) return denied;/.exec(h.body);
        assert(`${tag}: guardia del psicólogo antes del proveedor`, !!guard && guard.index < first, true);
      }
      if (calls.some((c) => TAKES_PROCESS_TEXT.includes(c[1]))) {
        assert(`${tag}: texto del proceso con tope`, /processPromptText\(|validateProcessInput\(/.test(h.body), true);
      }
    }
  }
  assert("hay handlers que gastan (la prueba no está vacía)", spendingHandlers >= 10, true);
}

// ----------------------------------------------------------------- Proveedores simulados
const calls = { llm: 0, signedUrl: 0, transcript: 0, supabase: [] as string[] };
const eleven = { failSignedUrl: false };
let pgState: { spend: SpendLedger | null; conflictOnce: boolean } = { spend: null, conflictOnce: false };

function llmServer(): Promise<http.Server> {
  const srv = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      calls.llm++;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({
        id: "msg_test", type: "message", role: "assistant", model: "test-double",
        content: [{ type: "text", text: "{}" }], stop_reason: "end_turn", stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      }));
    });
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv)));
}

// PostgREST mínimo: solo lo que usa updateSpend (GET spend, PATCH con filtro de versión).
function postgrestServer(): Promise<http.Server> {
  const srv = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const url = decodeURIComponent(req.url ?? "");
      calls.supabase.push(`${req.method} ${url}`);
      res.setHeader("content-type", "application/json");
      if (req.method === "GET") return res.end(JSON.stringify([{ spend: pgState.spend }]));
      if (req.method === "PATCH") {
        const m = /spend->>v=eq\.(\d+)/.exec(url);
        const matches = m ? pgState.spend?.v === Number(m[1]) : url.includes("spend=is.null") && pgState.spend === null;
        if (pgState.conflictOnce) {
          // Otra petición escribió entre la lectura y el UPDATE: el WHERE ya no coincide.
          pgState.conflictOnce = false;
          pgState.spend = { ...(pgState.spend ?? { v: 0 }), v: (pgState.spend?.v ?? 0) + 1, voiceStart: 1 };
          return res.end("[]");
        }
        if (!matches) return res.end("[]");
        pgState.spend = JSON.parse(body).spend;
        return res.end(JSON.stringify([{ id: "c1" }]));
      }
      res.statusCode = 400;
      res.end("{}");
    });
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv)));
}

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("https://api.elevenlabs.io/v1/convai/conversation/get-signed-url")) {
    calls.signedUrl++;
    if (eleven.failSignedUrl) return new Response("upstream down", { status: 500 });
    return Response.json({ signed_url: `wss://example.invalid/${calls.signedUrl}` });
  }
  if (url.startsWith("https://api.elevenlabs.io/v1/convai/conversations/")) {
    calls.transcript++;
    return Response.json({
      status: "done", metadata: { call_duration_secs: 42 },
      transcript: [{ role: "agent", message: "Hola jefe" }, { role: "user", message: "Hablemos de los entregables" }],
    });
  }
  if (url.startsWith("http://127.0.0.1:")) return realFetch(input as RequestInfo, init);
  throw new Error(`red bloqueada en la prueba: ${url}`);
}) as typeof fetch;

// PDF mínimo válido con texto (n páginas), para no depender de archivos binarios en el repo.
function makePdf(pages = 1): Uint8Array {
  const objs: string[] = [];
  const kids = Array.from({ length: pages }, (_, i) => `${4 + 2 * i} 0 R`).join(" ");
  objs.push("<< /Type /Catalog /Pages 2 0 R >>");
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`);
  objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  for (let i = 0; i < pages; i++) {
    const stream = `BT /F1 12 Tf 72 720 Td (Experiencia profesional: gerente de operaciones durante seis anios) Tj 0 -16 Td (Pagina ${i + 1}) Tj ET`;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`);
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  }
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

// ----------------------------------------------------------------- 3) Comportamiento
async function behaviour() {
  console.log("\nComportamiento (handlers reales, store de archivo temporal, proveedores simulados):");
  const llm = await llmServer();
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "aivals-spend-"));
  Object.assign(process.env, {
    ANTHROPIC_API_KEY: "test-key",
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${(llm.address() as { port: number }).port}`,
    ELEVENLABS_API_KEY: "test-key",
    ELEVENLABS_AGENT_ID: "agent_test",
    VOICE_START_LIMIT: "3",
    NODE_ENV: "development", // solo para el bypass de la guardia del psicólogo en esta prueba
    AUTH_DEV_BYPASS: "1",
  });
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.chdir(tmp); // el store de archivo escribe en <cwd>/.data

  const store = await import("../lib/store");
  const cvRoute = await import("../app/api/test/[token]/cv/route");
  const acRoute = await import("../app/api/test/[token]/ac/route");
  const voiceRoute = await import("../app/api/test/[token]/voice/route");
  const startRoute = await import("../app/api/test/[token]/voice/start/route");
  const humanRoute = await import("../app/api/test/[token]/route");
  const reopenRoute = await import("../app/api/candidates/[id]/reopen/route");
  const processesRoute = await import("../app/api/processes/route");
  const acGenRoute = await import("../app/api/processes/[id]/ac/route");
  const linkedinRoute = await import("../app/api/import/linkedin/route");
  assert("store de archivo", store.backend, "file");

  const proc = await store.createProcess({ name: "Proceso de prueba", puestoText: "Gerente", empresaText: "Empresa" });
  await store.saveAcBlueprint(proc.id, {
    generatedBy: "template", generatedAt: new Date().toISOString(), contextoPuesto: "ctx",
    charola: { instrucciones: "", items: [{ id: "i1", asunto: "a", de: "b", cuerpo: "c", competencias: [] }, { id: "i2", asunto: "a", de: "b", cuerpo: "c", competencias: [] }] },
    sjt: { instrucciones: "", escenarios: [{ id: "s1", situacion: "x", pregunta: "y", competencia: "z" }] },
    competencyKeys: [], approved: true, gentzaFiel: false,
  });
  await store.saveVoiceBlueprint(proc.id, {
    generatedBy: "template", generatedAt: new Date().toISOString(), contexto: "", instrucciones: "",
    scenario: { nombre_colaborador: "Andrés", puesto_colaborador: "Analista", historial_desempeno: "x", causa_legitima: "y" },
    competencyKeys: [], approved: true, gentzaFiel: false,
  });
  const cand = await store.addCandidate(proc.id, "Candidata de prueba");
  const tok = { params: { token: cand.token } };
  const byId = { params: { id: cand.id } };
  const ledger = async () => (await store.getCandidate(cand.id))!.candidate.spend;

  const post = (url: string, body?: BodyInit, headers?: Record<string, string>) =>
    new Request(`http://localhost${url}`, { method: "POST", body, headers });
  const json = (url: string, data: unknown) => post(url, JSON.stringify(data), { "content-type": "application/json" });
  const cvForm = (bytes: Uint8Array, type = "application/pdf", name = "cv.pdf") => {
    const fd = new FormData();
    fd.append("cv", new File([bytes as BlobPart], name, { type }));
    return post(`/api/test/${cand.token}/cv`, fd);
  };
  const reopen = (verticals: string[]) => reopenRoute.POST(json(`/api/candidates/${cand.id}/reopen`, { verticals }), byId);
  const status = (r: Response) => r.status;

  // --- CV
  let llm0 = calls.llm;
  assert("CV > 4 MB => 413", status(await cvRoute.POST(cvForm(new Uint8Array(LIMITS.cvFileBytes + 10), "application/pdf") as never, tok)), 413);
  assert("CV PNG con type pdf => 400 (magic bytes)", status(await cvRoute.POST(cvForm(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])) as never, tok)), 400);
  assert("CV con 25 páginas => 400", status(await cvRoute.POST(cvForm(makePdf(25)) as never, tok)), 400);
  assert("rechazos de CV no llaman al LLM", calls.llm - llm0, 0);
  assert("rechazos de CV no consumen presupuesto", (await ledger())?.cv ?? 0, 0);
  assert("CV válido => 200", status(await cvRoute.POST(cvForm(makePdf(2)) as never, tok)), 200);
  assert("CV válido => 1 llamada al LLM", calls.llm - llm0, 1);
  assert("CV repetido => 409", status(await cvRoute.POST(cvForm(makePdf(1)) as never, tok)), 409);
  assert("CV repetido no llama al LLM", calls.llm - llm0, 1);
  // Reabrir libera el CV; 5 subidas simultáneas => exactamente 1 evaluación.
  assert("psicólogo reabre CV => 200", status(await reopen(["cv"])), 200);
  assert("reabrir pone el contador en 0", (await ledger())?.cv ?? 0, 0);
  llm0 = calls.llm;
  const cvRace = await Promise.all(Array.from({ length: 5 }, () => cvRoute.POST(cvForm(makePdf(1)) as never, tok)));
  assert("5 CV simultáneos => un 200 y cuatro 409", cvRace.map(status).sort(), [200, 409, 409, 409, 409]);
  assert("5 CV simultáneos => 1 llamada al LLM", calls.llm - llm0, 1);

  // --- AC
  const acUrl = `/api/test/${cand.token}/ac`;
  const acGood = { charola: [{ itemId: "i1", accion: "Delegar", rationale: "Prioridad alta" }, { itemId: "i2", accion: "Posponer", rationale: "Puede esperar" }], sjt: [{ scenarioId: "s1", respuesta: "Escucho primero" }] };
  llm0 = calls.llm;
  assert("AC body > 256 KB => 413", status(await acRoute.POST(json(acUrl, { ...acGood, pad: "x".repeat(LIMITS.acBodyBytes) }) as never, tok)), 413);
  assert("AC id ajeno => 400", status(await acRoute.POST(json(acUrl, { ...acGood, charola: [{ itemId: "zz", accion: "x", rationale: "y" }] }) as never, tok)), 400);
  assert("AC respuesta larga => 400", status(await acRoute.POST(json(acUrl, { ...acGood, sjt: [{ scenarioId: "s1", respuesta: "x".repeat(LIMITS.acTextChars + 1) }] }) as never, tok)), 400);
  assert("AC JSON inválido => 400", status(await acRoute.POST(post(acUrl, "{nope", { "content-type": "application/json" }) as never, tok)), 400);
  assert("rechazos de AC no llaman al LLM", calls.llm - llm0, 0);
  assert("AC válido => 200", status(await acRoute.POST(json(acUrl, acGood) as never, tok)), 200);
  assert("AC repetido => 409", status(await acRoute.POST(json(acUrl, acGood) as never, tok)), 409);
  assert("AC => 1 llamada al LLM", calls.llm - llm0, 1);
  await reopen(["ac"]);
  llm0 = calls.llm;
  const acRace = await Promise.all(Array.from({ length: 4 }, () => acRoute.POST(json(acUrl, acGood) as never, tok)));
  assert("4 AC simultáneos => un 200", acRace.map(status).sort(), [200, 409, 409, 409]);
  assert("4 AC simultáneos => 1 llamada al LLM", calls.llm - llm0, 1);

  // --- Voz: URLs firmadas
  const startUrl = `/api/test/${cand.token}/voice/start`;
  const s0 = calls.signedUrl;
  const starts: number[] = [];
  for (let i = 0; i < 4; i++) starts.push(status(await startRoute.POST(post(startUrl), tok)));
  assert("voice/start: 3 permitidos y el 4o => 429", starts, [200, 200, 200, 429]);
  assert("voice/start: 3 URLs firmadas pedidas a ElevenLabs", calls.signedUrl - s0, 3);
  assert("voz agotada sin resultado => bloqueada (se ofrece Reabrir)", blockedVerticals((await store.getCandidate(cand.id))!.candidate), ["voz"]);
  await reopen(["voz"]);
  eleven.failSignedUrl = true;
  assert("voice/start con ElevenLabs caído => 502", status(await startRoute.POST(post(startUrl), tok)), 502);
  assert("…y el intento se devuelve", (await ledger())?.voiceStart ?? 0, 0);
  eleven.failSignedUrl = false;
  const startRace = await Promise.all(Array.from({ length: 6 }, () => startRoute.POST(post(startUrl), tok)));
  assert("6 voice/start simultáneos => 3×200 y 3×429", startRace.map(status).sort(), [200, 200, 200, 429, 429, 429]);
  await reopen(["voz"]);

  // --- Voz: transcript + calificación
  const voiceUrl = `/api/test/${cand.token}/voice`;
  llm0 = calls.llm;
  const t0 = calls.transcript;
  assert("voice body > 2 KB => 413", status(await voiceRoute.POST(json(voiceUrl, { conversationId: "c".repeat(3000) }) as never, tok)), 413);
  assert("voice conversationId con ruta => 400", status(await voiceRoute.POST(json(voiceUrl, { conversationId: "../../v1/user" }) as never, tok)), 400);
  assert("voice sin conversationId => 400", status(await voiceRoute.POST(json(voiceUrl, {}) as never, tok)), 400);
  assert("rechazos de voz no llaman a ElevenLabs ni al LLM", [calls.transcript - t0, calls.llm - llm0], [0, 0]);
  assert("flujo normal: voice/start => 200", status(await startRoute.POST(post(startUrl), tok)), 200);
  const voiceRace = await Promise.all(Array.from({ length: 3 }, () => voiceRoute.POST(json(voiceUrl, { conversationId: "conv_test123" }) as never, tok)));
  assert("3 envíos de voz simultáneos => un 200", voiceRace.map(status).sort(), [200, 409, 409]);
  assert("voz => 1 transcript y 1 llamada al LLM", [calls.transcript - t0, calls.llm - llm0], [1, 1]);
  assert("voz repetida => 409", status(await voiceRoute.POST(json(voiceUrl, { conversationId: "conv_test123" }) as never, tok)), 409);
  assert("voice/start tras completar => 409", status(await startRoute.POST(post(startUrl), tok)), 409);

  // --- Flujo completo de un candidato nuevo dentro del presupuesto (HUMAN no gasta)
  const c2 = await store.addCandidate(proc.id, "Segunda candidata");
  const tok2 = { params: { token: c2.token } };
  const flow = [
    status(await cvRoute.POST((() => { const fd = new FormData(); fd.append("cv", new File([makePdf(1) as BlobPart], "cv.pdf", { type: "application/pdf" })); return post(`/api/test/${c2.token}/cv`, fd); })() as never, tok2)),
    status(await acRoute.POST(json(`/api/test/${c2.token}/ac`, acGood) as never, tok2)),
    status(await startRoute.POST(post(`/api/test/${c2.token}/voice/start`), tok2)),
    status(await startRoute.POST(post(`/api/test/${c2.token}/voice/start`), tok2)), // reintento de llamada
    status(await voiceRoute.POST(json(`/api/test/${c2.token}/voice`, { conversationId: "conv_two" }) as never, tok2)),
  ];
  assert("candidato nuevo: CV, AC, 2 intentos de llamada y voz => todo 200", flow, [200, 200, 200, 200, 200]);
  const c2l = (await store.getCandidate(c2.id))!.candidate;
  assert("ledger del candidato nuevo", { cv: c2l.spend?.cv, ac: c2l.spend?.ac, voiceStart: c2l.spend?.voiceStart, voiceScore: c2l.spend?.voiceScore }, { cv: 1, ac: 1, voiceStart: 2, voiceScore: 1 });
  assert("HUMAN sin body => 400 (no gasta)", status(await humanRoute.POST(json(`/api/test/${c2.token}`, {}) as never, tok2)), 400);

  // --- Rutas del psicólogo: topes de entrada
  llm0 = calls.llm;
  assert("nuevo proceso con puesto > 15 000 => 400", status(await processesRoute.POST(json("/api/processes", { name: "x", puestoText: "p".repeat(LIMITS.puestoChars + 1) }) as never)), 400);
  assert("nuevo proceso body > 128 KB => 413", status(await processesRoute.POST(json("/api/processes", { name: "x", puestoText: "p".repeat(LIMITS.processBodyBytes) }) as never)), 413);
  assert("generar AC con body > 8 KB => 413", status(await acGenRoute.POST(json(`/api/processes/${proc.id}/ac`, { customization: { notas: "n".repeat(LIMITS.acGenBodyBytes) } }), { params: { id: proc.id } })), 413);
  assert("importar LinkedIn con link > 2048 => 400", status(await linkedinRoute.POST(json("/api/import/linkedin", { url: "https://www.linkedin.com/jobs/view/" + "1".repeat(LIMITS.urlChars) }))), 400);
  assert("rechazos del psicólogo no llaman al LLM", calls.llm - llm0, 0);
  assert("nuevo proceso válido => 200", status(await processesRoute.POST(json("/api/processes", { name: "Válido", puestoText: "Analista", empresaText: "X" }) as never)), 200);
  assert("nuevo proceso válido => UNO + escenario de voz (2 llamadas)", calls.llm - llm0, 2);

  llm.close();
  process.chdir(ROOT);
  await fs.rm(tmp, { recursive: true, force: true });
}

// ----------------------------------------------------------------- 4) CAS del store de Supabase
async function supabaseCas() {
  console.log("\nSupabase (compare-and-swap contra un PostgREST simulado):");
  const pg = await postgrestServer();
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${(pg.address() as { port: number }).port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
  const sbStore = await import("../lib/store/supabase");

  pgState = { spend: null, conflictOnce: false };
  calls.supabase = [];
  let r = await sbStore.updateSpend("c1", (cur) => claimLedger(cur, "cv", 1));
  assert("primer claim aplica", [r.applied, pgState.spend], [true, { v: 1, cv: 1 }]);
  assert("sin ledger previo filtra spend=is.null", calls.supabase.some((c) => c.startsWith("PATCH") && c.includes("spend=is.null")), true);
  calls.supabase = [];
  r = await sbStore.updateSpend("c1", (cur) => claimLedger(cur, "cv", 1));
  assert("segundo claim de cv => no aplica y no escribe", [r.applied, calls.supabase.filter((c) => c.startsWith("PATCH")).length], [false, 0]);

  pgState = { spend: { v: 4 }, conflictOnce: true };
  calls.supabase = [];
  r = await sbStore.updateSpend("c1", (cur) => claimLedger(cur, "voiceStart", 3));
  const patches = calls.supabase.filter((c) => c.startsWith("PATCH"));
  assert("UPDATE filtra por versión leída (spend->>v=eq.4)", patches[0]?.includes("spend->>v=eq.4"), true);
  assert("conflicto => relee y reintenta con la versión nueva (eq.5)", [patches.length, patches[1]?.includes("spend->>v=eq.5")], [2, true]);
  assert("el reintento suma sobre el valor nuevo", [r.applied, pgState.spend], [true, { v: 6, voiceStart: 2 }]);
  pg.close();
}

(async () => {
  policy();
  await coverage();
  await behaviour();
  await supabaseCas();
})()
  .catch((e) => { ok = false; console.error(e); })
  .finally(() => {
    console.log(ok ? "\n✅ SPEND OK" : "\n❌ FALLÓ");
    process.exit(ok ? 0 : 1);
  });
