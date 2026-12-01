// Límites de gasto en las rutas. Patrón (igual de explícito que requireRecruiterApi):
//
//   const body = await readJsonCapped(req, LIMITS.acBodyBytes);   // 413 si excede
//   if (!body.ok) return body.res;
//   ...validar...
//   const over = await claimSpend(candidate.id, "ac");             // 409/429 si se agotó
//   if (over) return over;
//   ...recién aquí se llama al LLM / ElevenLabs...
//
// `pnpm test:spend` falla si una ruta que gasta no sigue este orden.
import { NextResponse } from "next/server";
import { updateSpend } from "@/lib/store";
import {
  budgetLeft, claimLedger, exhaustedStatus, releaseLedger, spendLimit,
  type SpendKind, type SpendLedger,
} from "./policy";

const EXHAUSTED: Record<SpendKind, string> = {
  cv: "Tu CV ya se registró. Si necesitas cambiarlo, pide a tu evaluador que reabra esta actividad.",
  ac: "Este ejercicio ya se había enviado.",
  voiceScore: "Esta conversación ya se registró.",
  voiceStart: "Alcanzaste el máximo de intentos de llamada. Pide a tu evaluador que reabra el ejercicio de voz.",
};

function exhausted(kind: SpendKind): NextResponse {
  return NextResponse.json({ error: EXHAUSTED[kind], code: "budget_exhausted" }, { status: exhaustedStatus(kind) });
}

// Chequeo barato y NO atómico, para cortar antes de leer el body. La garantía la da claimSpend.
export function spendExhausted(ledger: SpendLedger | null | undefined, kind: SpendKind): NextResponse | null {
  return budgetLeft(ledger, kind, spendLimit(kind)) ? null : exhausted(kind);
}

// Reserva atómica de una unidad en el registro del candidato. Devuelve la respuesta de rechazo,
// o null si se reservó. Si el store falla (p. ej. falta la columna `spend`), responde 503:
// falla cerrado, nunca deja pasar el gasto sin contarlo.
export async function claimSpend(candidateId: string, kind: SpendKind): Promise<NextResponse | null> {
  try {
    const r = await updateSpend(candidateId, (cur) => claimLedger(cur, kind, spendLimit(kind)));
    return r.applied ? null : exhausted(kind);
  } catch (e) {
    console.error(`[spend] claim ${kind}:`, e);
    return NextResponse.json(
      { error: "No se pudo verificar el límite de uso. Intenta más tarde.", code: "budget_unavailable" },
      { status: 503 }
    );
  }
}

// Devuelve la unidad cuando el proveedor falló ANTES de entregar algo (sin URL firmada, sin
// transcript, sin captura guardada). Si ya se llamó al LLM no se devuelve: ese gasto ocurrió.
export async function releaseSpend(candidateId: string, kind: SpendKind): Promise<void> {
  try {
    await updateSpend(candidateId, (cur) => releaseLedger(cur, kind));
  } catch (e) {
    console.error(`[spend] release ${kind}:`, e);
  }
}

// ----------------------------------------------------------------- Body con tope
type Read<T> = { ok: true; data: T } | { ok: false; res: NextResponse };

function tooLarge(max: number): { ok: false; res: NextResponse } {
  return { ok: false, res: NextResponse.json({ error: `Petición demasiado grande (máx. ${Math.round(max / 1024)} KB)` }, { status: 413 }) };
}

// Lee el body en streaming y corta en cuanto pasa del tope (no confía en Content-Length, que
// puede faltar o mentir; si viene y ya excede, corta sin leer nada).
export async function readBodyCapped(req: Request, maxBytes: number): Promise<Read<Uint8Array>> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return tooLarge(maxBytes);
  if (!req.body) return { ok: true, data: new Uint8Array(0) };
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return tooLarge(maxBytes);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return { ok: true, data: out };
}

// JSON con tope. Body vacío => {} (algunas rutas lo aceptan opcional). JSON inválido => 400.
export async function readJsonCapped(req: Request, maxBytes: number): Promise<Read<unknown>> {
  const raw = await readBodyCapped(req, maxBytes);
  if (!raw.ok) return raw;
  if (raw.data.byteLength === 0) return { ok: true, data: {} };
  try {
    return { ok: true, data: JSON.parse(new TextDecoder().decode(raw.data)) };
  } catch {
    return { ok: false, res: NextResponse.json({ error: "JSON inválido" }, { status: 400 }) };
  }
}

// multipart/form-data con tope (el body entero nunca pasa del máximo en memoria).
export async function readFormCapped(req: Request, maxBytes: number): Promise<Read<FormData>> {
  const raw = await readBodyCapped(req, maxBytes);
  if (!raw.ok) return raw;
  try {
    // raw.data se creó con su propio ArrayBuffer (offset 0, largo exacto).
    const form = await new Response(raw.data.buffer as ArrayBuffer, { headers: { "content-type": req.headers.get("content-type") ?? "" } }).formData();
    return { ok: true, data: form };
  } catch {
    return { ok: false, res: NextResponse.json({ error: "Formulario inválido" }, { status: 400 }) };
  }
}
