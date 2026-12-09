import { NextResponse } from "next/server";
import { rejectInDemo } from "@/lib/auth/server";
import { vozKeyOk } from "@/lib/vitrina/voz";
import { entrevistaLiveConfigured, puestoBySlug, signedUrlEntrevista, variablesDeLlamada } from "@/lib/vitrina/entrevista";

// Inicia la entrevista de demostración: URL firmada + el puesto de muestra elegido.
// No lee ni guarda datos de candidatos.
export async function POST(req: Request) {
  const demo = rejectInDemo(); // demo pública: 403, la voz no existe ahí
  if (demo) return demo;
  const body = await req.json().catch(() => ({}));
  if (!entrevistaLiveConfigured() || !vozKeyOk(body?.k)) {
    return NextResponse.json({ error: "La entrevista en vivo no está disponible." }, { status: 403 });
  }
  const nombre = typeof body?.nombre === "string" ? body.nombre.replace(/[^\p{L}\p{M} .'-]/gu, "").trim().slice(0, 40) : "";
  try {
    const signedUrl = await signedUrlEntrevista();
    return NextResponse.json({ signedUrl, dynamicVariables: variablesDeLlamada(puestoBySlug(body?.puesto), nombre) });
  } catch (e) {
    console.error("[VITRINA] entrevista/start:", e);
    return NextResponse.json({ error: "No se pudo iniciar la entrevista." }, { status: 502 });
  }
}
