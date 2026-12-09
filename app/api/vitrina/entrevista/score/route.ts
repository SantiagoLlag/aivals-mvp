import { NextResponse } from "next/server";
import { rejectInDemo } from "@/lib/auth/server";
import { getTranscript } from "@/lib/voice/elevenlabs";
import { vozKeyOk } from "@/lib/vitrina/voz";
import { entrevistaLiveConfigured, leerEntrevista, puestoBySlug } from "@/lib/vitrina/entrevista";

export const maxDuration = 120;

// Al colgar: trae la transcripción y propone una lectura de la evidencia por competencia.
// No guarda nada: la respuesta vive solo en la pantalla de quien hizo la entrevista.
export async function POST(req: Request) {
  const demo = rejectInDemo(); // demo pública: 403, ni voz ni IA
  if (demo) return demo;
  const body = await req.json().catch(() => ({}));
  if (!entrevistaLiveConfigured() || !vozKeyOk(body?.k)) {
    return NextResponse.json({ error: "La entrevista en vivo no está disponible." }, { status: 403 });
  }
  const id = typeof body?.conversationId === "string" ? body.conversationId : "";
  if (!/^[\w-]{6,80}$/.test(id)) return NextResponse.json({ error: "Conversación inválida." }, { status: 400 });
  try {
    const { transcript, durationSecs } = await getTranscript(id);
    if (transcript.filter((t) => t.role === "user").length === 0) {
      return NextResponse.json({ error: "La entrevista fue muy corta para leerla. Intenta de nuevo." }, { status: 422 });
    }
    const lectura = await leerEntrevista(puestoBySlug(body?.puesto), transcript);
    return NextResponse.json({ transcript, durationSecs: durationSecs ?? null, ...lectura });
  } catch (e) {
    console.error("[VITRINA] entrevista/score:", e);
    return NextResponse.json({ error: "No se pudo leer la entrevista." }, { status: 502 });
  }
}
