import { NextResponse } from "next/server";
import { rejectInDemo } from "@/lib/auth/server";
import { getTranscript } from "@/lib/voice/elevenlabs";
import { scoreVoice } from "@/lib/voice/ai";
import { competencyNombre } from "@/lib/insights/triangulation";
import { vozKeyOk } from "@/lib/vitrina/voz";
import { muestra } from "@/lib/vitrina/data";

export const maxDuration = 120;

// Al colgar: trae la transcripción y propone puntajes con la misma rúbrica del producto.
// No guarda nada: la respuesta vive solo en la pantalla de quien practicó.
export async function POST(req: Request) {
  const demo = rejectInDemo(); // demo pública: 403, ni voz ni IA
  if (demo) return demo;
  const body = await req.json().catch(() => ({}));
  if (!vozKeyOk(body?.k)) return NextResponse.json({ error: "La llamada en vivo no está disponible." }, { status: 403 });
  const id = typeof body?.conversationId === "string" ? body.conversationId : "";
  if (!/^[\w-]{6,80}$/.test(id)) return NextResponse.json({ error: "Conversación inválida." }, { status: 400 });
  try {
    const { transcript, durationSecs } = await getTranscript(id);
    if (transcript.filter((t) => t.role === "user").length === 0) {
      return NextResponse.json({ error: "La llamada fue muy corta para calificarla. Intenta de nuevo." }, { status: 422 });
    }
    const { proc } = muestra();
    const cal = await scoreVoice(proc.voiceBlueprint!, { conversationId: id, transcript, durationSecs, submittedAt: new Date().toISOString() });
    return NextResponse.json({
      transcript,
      durationSecs: durationSecs ?? null,
      calificado: cal.source === "ai",
      resumen: cal.resumen,
      scores: cal.porCompetencia.map((p) => ({ competencia: competencyNombre(p.competency), score: p.score, rationale: p.rationale, evidence: p.evidence })),
    });
  } catch (e) {
    console.error("[VITRINA] voz/score:", e);
    return NextResponse.json({ error: "No se pudo calificar la conversación." }, { status: 502 });
  }
}
