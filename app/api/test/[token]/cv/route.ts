import { NextRequest, NextResponse } from "next/server";
import { getCandidateByToken, saveCv } from "@/lib/store";
import { extractCvText, CvTooManyPagesError } from "@/lib/cv/extract";
import { evaluateCvIsolated } from "@/lib/cv/ai";
import { LIMITS, isPdfMagic, processPromptText } from "@/lib/spend/policy";
import { claimSpend, readFormCapped, spendExhausted } from "@/lib/spend/server";

export const maxDuration = 60;

// El candidato sube su CV (PDF). Se extrae el texto y se evalúa AISLADO contra el puesto.
// Una sola evaluación por candidato (409 al repetir) hasta que el psicólogo reabra el CV.
export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  const found = await getCandidateByToken(params.token);
  if (!found) return NextResponse.json({ error: "Token inválido" }, { status: 404 });
  const { process: proc, candidate } = found;
  if (candidate.cv) return NextResponse.json({ error: "Tu CV ya se registró." }, { status: 409 });
  const spent = spendExhausted(candidate.spend, "cv");
  if (spent) return spent;

  const form = await readFormCapped(req, LIMITS.cvBodyBytes);
  if (!form.ok) return form.res;
  const file = form.data.get("cv");
  if (!(file instanceof File)) return NextResponse.json({ error: "Falta el archivo" }, { status: 400 });
  if (file.size > LIMITS.cvFileBytes) {
    return NextResponse.json({ error: `El archivo es muy grande (máx. ${LIMITS.cvFileBytes / 1024 / 1024} MB)` }, { status: 413 });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  // El tipo lo declara el navegador; el contenido manda.
  if (file.type !== "application/pdf" || !isPdfMagic(bytes)) {
    return NextResponse.json({ error: "El CV debe ser un PDF" }, { status: 400 });
  }

  let text = "";
  try {
    text = await extractCvText(bytes, LIMITS.cvPages);
  } catch (e) {
    if (e instanceof CvTooManyPagesError) {
      return NextResponse.json({ error: `El PDF tiene demasiadas páginas (máx. ${LIMITS.cvPages})` }, { status: 400 });
    }
    return NextResponse.json({ error: "No se pudo leer el PDF" }, { status: 400 });
  }
  if (text.length < 50) {
    return NextResponse.json({ error: "El PDF no contiene texto legible (¿es una imagen escaneada?)" }, { status: 400 });
  }

  // Reserva atómica justo antes del LLM: un PDF inválido no consume el intento.
  const over = await claimSpend(candidate.id, "cv");
  if (over) return over;

  const { puesto, empresa } = processPromptText(proc);
  const isolated = await evaluateCvIsolated(text, puesto, empresa, proc.reference?.raw);
  await saveCv(candidate.id, {
    fileName: file.name.slice(0, 200), uploadedAt: new Date().toISOString(), text, chars: text.length, isolated,
  });
  return NextResponse.json({ ok: true });
}
