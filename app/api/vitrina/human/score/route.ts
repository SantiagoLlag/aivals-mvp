import { NextResponse } from "next/server";
import { rejectInDemo } from "@/lib/auth/server";
import { calificar, humanDemoEnabled } from "@/lib/vitrina/human-demo-server";

// Califica el demo en vivo del test HUMAN con el motor determinista del producto. Sin IA y sin
// guardar nada: el resultado vive solo en la pantalla de quien contestó.
export async function POST(req: Request) {
  const demo = rejectInDemo();
  if (demo) return demo;
  if (!humanDemoEnabled()) return NextResponse.json({ error: "No disponible." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const x = calificar(body?.respuestas);
  if ("error" in x) return NextResponse.json({ error: x.error }, { status: 422 });
  return NextResponse.json(x.out);
}
