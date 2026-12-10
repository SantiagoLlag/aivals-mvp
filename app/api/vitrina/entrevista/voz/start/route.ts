import { NextResponse } from "next/server";
import { rejectInDemo } from "@/lib/auth/server";
import { vozKeyOk } from "@/lib/vitrina/voz";
import { puestoBySlug } from "@/lib/vitrina/entrevista";
import { entrevistaVozConfigured, signedUrlEntrevistaVoz, variablesEntrevistaVoz } from "@/lib/vitrina/entrevista-voz";

// Inicia la guía de voz del resultado de la entrevista: URL firmada + lo que ya está en pantalla,
// para que la agente lo explique. No lee ni guarda datos de candidatos.
export async function POST(req: Request) {
  const demo = rejectInDemo(); // demo pública: 403, la voz no existe ahí
  if (demo) return demo;
  const body = await req.json().catch(() => ({}));
  if (!entrevistaVozConfigured() || !vozKeyOk(body?.k)) {
    return NextResponse.json({ error: "La guía de voz no está disponible." }, { status: 403 });
  }
  const nombre = typeof body?.nombre === "string" ? body.nombre.replace(/[^\p{L}\p{M} .'-]/gu, "").trim().slice(0, 40) : "";
  try {
    const signedUrl = await signedUrlEntrevistaVoz();
    return NextResponse.json({ signedUrl, dynamicVariables: variablesEntrevistaVoz(puestoBySlug(body?.puesto), nombre, body?.cifras, body?.resultado) });
  } catch (e) {
    console.error("[VITRINA] entrevista/voz/start:", e);
    return NextResponse.json({ error: "No se pudo iniciar la guía de voz." }, { status: 502 });
  }
}
