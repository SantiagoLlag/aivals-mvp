// Límites de gasto (IA y voz) — funciones PURAS (sin Next ni store) para poder probarlas con
// `pnpm test:spend` y usarlas también en componentes de cliente (maxLength de los campos).
// La aplicación real vive en lib/spend/server.ts (rutas) y en el store (updateSpend).
//
// Dos capas:
//  1) Topes de entrada: tamaño del body, del archivo y de cada campo que llega a un prompt.
//  2) Presupuesto por candidato, guardado EN su registro (candidates.spend): sobrevive a los
//     cold starts de Vercel porque no vive en memoria. Cada rama que gasta (LLM o ElevenLabs)
//     reserva una unidad de forma atómica ANTES de llamar al proveedor.

// ----------------------------------------------------------------- Topes de entrada
export const LIMITS = {
  // Candidato (rutas públicas por token)
  cvFileBytes: 4 * 1024 * 1024, // Vercel corta cualquier body arriba de ~4.5 MB
  cvBodyBytes: 4 * 1024 * 1024 + 64 * 1024, // archivo + overhead del multipart
  cvPages: 20,
  acBodyBytes: 256 * 1024,
  acMaxResponses: 20, // por sección (charola / SJT); los ejercicios generados traen 5-7
  acTextChars: 3000, // por respuesta (rationale / respuesta del SJT)
  acActionChars: 100,
  acIdChars: 64,
  voiceBodyBytes: 2 * 1024,
  // Psicólogo (rutas con sesión)
  processBodyBytes: 128 * 1024,
  nameChars: 200,
  puestoChars: 15000, // la importación de LinkedIn trae hasta 10 000
  empresaChars: 5000,
  acGenBodyBytes: 8 * 1024,
  linkedinBodyBytes: 4 * 1024,
  urlChars: 2048,
} as const;

// ----------------------------------------------------------------- Presupuesto por candidato
// cv: evaluación del CV (LLM) · ac: calificación del AC (LLM) · voiceScore: transcript de
// ElevenLabs + calificación (LLM) · voiceStart: URLs firmadas de ElevenLabs (cada una abre una llamada).
export type SpendKind = "cv" | "ac" | "voiceScore" | "voiceStart";
export const SPEND_KINDS: SpendKind[] = ["cv", "ac", "voiceScore", "voiceStart"];

// `v` sube en cada cambio: el store de Supabase lo usa como compare-and-swap.
export interface SpendLedger {
  v: number;
  cv?: number;
  ac?: number;
  voiceScore?: number;
  voiceStart?: number;
}

export const VOICE_START_DEFAULT = 3;
export const VOICE_START_MAX = 10;

type Env = Record<string, string | undefined>;

// VOICE_START_LIMIT: intentos de llamada por candidato (1-10, default 3). Valor inválido => default.
export function spendLimit(kind: SpendKind, env: Env = process.env): number {
  if (kind !== "voiceStart") return 1;
  const raw = (env.VOICE_START_LIMIT ?? "").trim();
  if (!/^\d+$/.test(raw)) return VOICE_START_DEFAULT;
  const n = Number(raw);
  return n >= 1 && n <= VOICE_START_MAX ? n : VOICE_START_DEFAULT;
}

export function spendUsed(ledger: SpendLedger | null | undefined, kind: SpendKind): number {
  const n = ledger?.[kind];
  return typeof n === "number" && n > 0 ? n : 0;
}

export function budgetLeft(ledger: SpendLedger | null | undefined, kind: SpendKind, limit: number): boolean {
  return spendUsed(ledger, kind) < limit;
}

// Reserva una unidad. null = presupuesto agotado (no se escribe nada).
export function claimLedger(cur: SpendLedger | null | undefined, kind: SpendKind, limit: number): SpendLedger | null {
  if (!budgetLeft(cur, kind, limit)) return null;
  return { ...(cur ?? { v: 0 }), [kind]: spendUsed(cur, kind) + 1, v: (cur?.v ?? 0) + 1 };
}

// Devuelve una unidad (el proveedor falló antes de entregar nada). null = no había qué devolver.
export function releaseLedger(cur: SpendLedger | null | undefined, kind: SpendKind): SpendLedger | null {
  if (!cur || spendUsed(cur, kind) === 0) return null;
  return { ...cur, [kind]: spendUsed(cur, kind) - 1, v: cur.v + 1 };
}

// Pone en cero los contadores (lo hace el psicólogo al reabrir). null = ya estaban en cero.
export function resetLedger(cur: SpendLedger | null | undefined, kinds: SpendKind[]): SpendLedger | null {
  if (!cur || kinds.every((k) => spendUsed(cur, k) === 0)) return null;
  const next: SpendLedger = { ...cur, v: cur.v + 1 };
  for (const k of kinds) delete next[k];
  return next;
}

// Qué contadores devuelve "Reabrir" por vertical (HUMAN y Big Five no gastan).
export const REOPEN_RESETS: Record<"human" | "cv" | "ac" | "voz" | "bigfive", SpendKind[]> = {
  human: [],
  bigfive: [],
  cv: ["cv"],
  ac: ["ac"],
  voz: ["voiceScore", "voiceStart"],
};

// Status HTTP al agotar: las de "una sola vez" son conflicto (ya se hizo); los intentos de
// llamada son demasiadas peticiones.
export function exhaustedStatus(kind: SpendKind): 409 | 429 {
  return kind === "voiceStart" ? 429 : 409;
}

// Verticales con el presupuesto gastado pero SIN resultado guardado (p. ej. agotó los intentos
// de llamada sin terminar). El panel las ofrece en "Reabrir" para que el psicólogo las libere.
export function blockedVerticals(
  c: { cv?: unknown; acResult?: unknown; voiceResult?: unknown; spend?: SpendLedger | null },
  env: Env = process.env
): ("cv" | "ac" | "voz")[] {
  const out: ("cv" | "ac" | "voz")[] = [];
  if (!c.cv && spendUsed(c.spend, "cv") > 0) out.push("cv");
  if (!c.acResult && spendUsed(c.spend, "ac") > 0) out.push("ac");
  if (!c.voiceResult && (spendUsed(c.spend, "voiceScore") > 0 || !budgetLeft(c.spend, "voiceStart", spendLimit("voiceStart", env)))) {
    out.push("voz");
  }
  return out;
}

// ----------------------------------------------------------------- Validadores de entrada
export type Check<T> = { ok: true; value: T } | { ok: false; error: string };

// PDF por contenido, no por la extensión ni el Content-Type: "%PDF-" en el primer KB (la spec
// lo permite tras basura inicial).
export function isPdfMagic(bytes: Uint8Array): boolean {
  const head = bytes.subarray(0, 1024);
  for (let i = 0; i + 5 <= head.length; i++) {
    if (head[i] === 0x25 && head[i + 1] === 0x50 && head[i + 2] === 0x44 && head[i + 3] === 0x46 && head[i + 4] === 0x2d) return true;
  }
  return false;
}

// Id de conversación de ElevenLabs: va en la ruta de su API, así que solo [A-Za-z0-9_-].
export function validConversationId(x: unknown): x is string {
  return typeof x === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(x);
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

// Respuestas del AC: solo ids del ejercicio aprobado, sin duplicados, con tope por campo.
export function validateAcCapture(
  body: unknown,
  blueprint: { charola: { items: { id: string }[] }; sjt: { escenarios: { id: string }[] } }
): Check<{ charola: { itemId: string; accion: string; rationale: string }[]; sjt: { scenarioId: string; respuesta: string }[] }> {
  if (!isObj(body)) return { ok: false, error: "Body inválido" };
  const charolaIn = body.charola ?? [];
  const sjtIn = body.sjt ?? [];
  if (!Array.isArray(charolaIn) || !Array.isArray(sjtIn)) return { ok: false, error: "Formato inválido" };
  if (charolaIn.length > LIMITS.acMaxResponses || sjtIn.length > LIMITS.acMaxResponses) {
    return { ok: false, error: "Demasiadas respuestas" };
  }
  const itemIds = new Set(blueprint.charola.items.map((i) => i.id));
  const scenIds = new Set(blueprint.sjt.escenarios.map((s) => s.id));
  const str = (v: unknown, max: number) => typeof v === "string" && v.length <= max;

  const charola: { itemId: string; accion: string; rationale: string }[] = [];
  const seenI = new Set<string>();
  for (const r of charolaIn) {
    if (!isObj(r) || !str(r.itemId, LIMITS.acIdChars) || !itemIds.has(r.itemId as string) || seenI.has(r.itemId as string)) {
      return { ok: false, error: "Respuesta de la charola inválida" };
    }
    const accion = r.accion ?? "";
    const rationale = r.rationale ?? "";
    if (!str(accion, LIMITS.acActionChars) || !str(rationale, LIMITS.acTextChars)) {
      return { ok: false, error: `Respuesta demasiado larga (máx. ${LIMITS.acTextChars} caracteres)` };
    }
    seenI.add(r.itemId as string);
    charola.push({ itemId: r.itemId as string, accion: accion as string, rationale: rationale as string });
  }
  const sjt: { scenarioId: string; respuesta: string }[] = [];
  const seenS = new Set<string>();
  for (const r of sjtIn) {
    if (!isObj(r) || !str(r.scenarioId, LIMITS.acIdChars) || !scenIds.has(r.scenarioId as string) || seenS.has(r.scenarioId as string)) {
      return { ok: false, error: "Respuesta del SJT inválida" };
    }
    const respuesta = r.respuesta ?? "";
    if (!str(respuesta, LIMITS.acTextChars)) {
      return { ok: false, error: `Respuesta demasiado larga (máx. ${LIMITS.acTextChars} caracteres)` };
    }
    seenS.add(r.scenarioId as string);
    sjt.push({ scenarioId: r.scenarioId as string, respuesta: respuesta as string });
  }
  return { ok: true, value: { charola, sjt } };
}

// Nuevo proceso: el puesto y la empresa van directo al prompt del Evaluador UNO.
export function validateProcessInput(body: unknown): Check<{ name: string; puestoText: string; empresaText: string }> {
  if (!isObj(body)) return { ok: false, error: "Body inválido" };
  const name = body.name;
  const puestoText = body.puestoText ?? "";
  const empresaText = body.empresaText ?? "";
  if (!name || typeof name !== "string") return { ok: false, error: "Falta el nombre" };
  if (typeof puestoText !== "string" || typeof empresaText !== "string") return { ok: false, error: "Formato inválido" };
  if (name.length > LIMITS.nameChars) return { ok: false, error: `Nombre demasiado largo (máx. ${LIMITS.nameChars})` };
  if (puestoText.length > LIMITS.puestoChars) return { ok: false, error: `Puesto demasiado largo (máx. ${LIMITS.puestoChars} caracteres)` };
  if (empresaText.length > LIMITS.empresaChars) return { ok: false, error: `Empresa demasiado larga (máx. ${LIMITS.empresaChars} caracteres)` };
  return { ok: true, value: { name, puestoText, empresaText } };
}

// Texto del proceso tal como entra a un prompt. Recorta también procesos creados antes de los
// topes (la validación de arriba solo aplica a los nuevos).
export function processPromptText(p: { puestoText?: string; empresaText?: string }): { puesto: string; empresa: string } {
  return {
    puesto: (p.puestoText ?? "").slice(0, LIMITS.puestoChars),
    empresa: (p.empresaText ?? "").slice(0, LIMITS.empresaChars),
  };
}
