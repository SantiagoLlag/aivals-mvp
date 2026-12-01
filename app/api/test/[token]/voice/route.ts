import { NextRequest, NextResponse } from "next/server";
import { getCandidateByToken, saveVoiceResult } from "@/lib/store";
import { getTranscript } from "@/lib/voice/elevenlabs";
import { scoreVoice } from "@/lib/voice/ai";
import { LIMITS, validConversationId } from "@/lib/spend/policy";
import { claimSpend, readJsonCapped, releaseSpend, spendExhausted } from "@/lib/spend/server";

export const maxDuration = 120;

// El candidato terminó la llamada: jala el transcript, guarda captura y corre la calificación ORCSE.
// Una sola vez por candidato (transcript + IA), hasta que el psicólogo reabra la voz.
export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  const found = await getCandidateByToken(params.token);
  if (!found) return NextResponse.json({ error: "Token inválido" }, { status: 404 });
  const { process: proc, candidate } = found;
  if (!proc.voiceBlueprint?.approved) return NextResponse.json({ error: "No disponible" }, { status: 400 });
  if (candidate.voiceResult) return NextResponse.json({ error: "Ya completado" }, { status: 409 });
  const spent = spendExhausted(candidate.spend, "voiceScore");
  if (spent) return spent;

  const body = await readJsonCapped(req, LIMITS.voiceBodyBytes);
  if (!body.ok) return body.res;
  const conversationId = (body.data as { conversationId?: unknown })?.conversationId;
  if (!validConversationId(conversationId)) return NextResponse.json({ error: "Falta conversationId" }, { status: 400 });

  const over = await claimSpend(candidate.id, "voiceScore");
  if (over) return over;

  let pulled: Awaited<ReturnType<typeof getTranscript>>;
  try {
    pulled = await getTranscript(conversationId);
  } catch (e) {
    // ElevenLabs no respondió: no hay captura ni IA gastada, se devuelve el intento.
    await releaseSpend(candidate.id, "voiceScore");
    console.error("[voice] getTranscript:", e);
    return NextResponse.json({ error: "No se pudo recuperar la conversación" }, { status: 502 });
  }
  const { transcript, durationSecs, analysis } = pulled;
  const captura = { conversationId, transcript, durationSecs, analysis, submittedAt: new Date().toISOString() };
  // 1) Captura primero (suspender el juicio)
  await saveVoiceResult(candidate.id, { captura });
  // 2) Calificación ORCSE (insumo para el psicólogo)
  const calificacion = await scoreVoice(proc.voiceBlueprint, captura);
  await saveVoiceResult(candidate.id, { captura, calificacion });
  return NextResponse.json({ ok: true, turns: transcript.length });
}
