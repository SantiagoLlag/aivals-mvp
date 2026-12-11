import { NextResponse } from "next/server";
import { rejectInDemo } from "@/lib/auth/server";
import { analizar, calificar, humanDemoEnabled, humanDemoKeyOk } from "@/lib/vitrina/human-demo-server";

export const maxDuration = 90;

// Lectura integrada que propone la IA para el demo del HUMAN. El servidor vuelve a calificar las
// respuestas (no confía en puntajes del navegador) y la IA solo recibe los datos ya calculados.
// Exige la clave de sesión guiada. No guarda nada.
export async function POST(req: Request) {
  const demo = rejectInDemo();
  if (demo) return demo;
  if (!humanDemoEnabled()) return NextResponse.json({ error: "No disponible." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  if (!humanDemoKeyOk(body?.k)) return NextResponse.json({ error: "La lectura de la IA no está disponible en esta sesión." }, { status: 403 });
  const x = calificar(body?.respuestas);
  if ("error" in x) return NextResponse.json({ error: x.error }, { status: 422 });
  try {
    const a = await analizar(x.res, x.out);
    if (!a) return NextResponse.json({ error: "La IA no devolvió una lectura válida." }, { status: 502 });
    return NextResponse.json(a);
  } catch {
    return NextResponse.json({ error: "La IA no respondió." }, { status: 502 });
  }
}
