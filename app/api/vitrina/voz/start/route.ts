import { NextResponse } from "next/server";
import { rejectInDemo } from "@/lib/auth/server";
import { getSignedUrl } from "@/lib/voice/elevenlabs";
import { vozKeyOk } from "@/lib/vitrina/voz";
import { muestra } from "@/lib/vitrina/data";

// Inicia la llamada de práctica de la vitrina: URL firmada + el caso sintético de muestra.
// No lee ni guarda datos de candidatos.
export async function POST(req: Request) {
  const demo = rejectInDemo(); // demo pública: 403, la voz no existe ahí
  if (demo) return demo;
  const body = await req.json().catch(() => ({}));
  if (!vozKeyOk(body?.k)) return NextResponse.json({ error: "La llamada en vivo no está disponible." }, { status: 403 });
  const { proc } = muestra();
  const bp = proc.voiceBlueprint!;
  const nombre = typeof body?.nombre === "string" ? body.nombre.trim().slice(0, 40) : "";
  try {
    const signedUrl = await getSignedUrl();
    return NextResponse.json({
      signedUrl,
      dynamicVariables: {
        nombre_jefe: nombre || "tu jefa",
        nombre_colaborador: bp.scenario.nombre_colaborador,
        puesto_colaborador: bp.scenario.puesto_colaborador,
        empresa: "una distribuidora regional",
        historial_desempeno: bp.scenario.historial_desempeno,
        causa_legitima: bp.scenario.causa_legitima,
      },
    });
  } catch (e) {
    console.error("[VITRINA] voz/start:", e);
    return NextResponse.json({ error: "No se pudo iniciar la llamada." }, { status: 502 });
  }
}
