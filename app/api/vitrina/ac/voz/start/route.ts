import { NextResponse } from "next/server";
import { rejectInDemo } from "@/lib/auth/server";
import { vozKeyOk } from "@/lib/vitrina/voz";
import { acVozConfigured, signedUrlAcVoz, variablesAcVoz, type AcVozTipo } from "@/lib/vitrina/ac-voz";

// Inicia una guía de voz del demo del Assessment Center: URL firmada + variables de la llamada.
// "guia" explica la práctica; "resultados" recibe lo que ya está en pantalla para explicarlo.
// No lee ni guarda datos de candidatos.
export async function POST(req: Request) {
  const demo = rejectInDemo(); // demo pública: 403, la voz no existe ahí
  if (demo) return demo;
  const body = await req.json().catch(() => ({}));
  if (!acVozConfigured() || !vozKeyOk(body?.k)) {
    return NextResponse.json({ error: "La guía de voz no está disponible." }, { status: 403 });
  }
  const tipo: AcVozTipo | null = body?.tipo === "guia" || body?.tipo === "resultados" ? body.tipo : null;
  if (!tipo) return NextResponse.json({ error: "Guía inválida." }, { status: 400 });
  const nombre = typeof body?.nombre === "string" ? body.nombre.replace(/[^\p{L}\p{M} .'-]/gu, "").trim().slice(0, 40) : "";
  try {
    const signedUrl = await signedUrlAcVoz(tipo);
    return NextResponse.json({ signedUrl, dynamicVariables: variablesAcVoz(tipo, nombre, body?.respuestas, body?.resultado) });
  } catch (e) {
    console.error("[VITRINA] ac/voz/start:", e);
    return NextResponse.json({ error: "No se pudo iniciar la guía de voz." }, { status: 502 });
  }
}
