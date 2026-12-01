import { NextRequest, NextResponse } from "next/server";
import { getCandidateByToken, saveAcResult } from "@/lib/store";
import { scoreAc } from "@/lib/ac/ai";
import type { AcCapture } from "@/lib/ac/types";
import { LIMITS, validateAcCapture } from "@/lib/spend/policy";
import { claimSpend, readJsonCapped, releaseSpend, spendExhausted } from "@/lib/spend/server";

// El candidato envía sus respuestas del AC. Se guarda la CAPTURA (verbatim) y luego se
// corre la CALIFICACIÓN (ORCSE) — separadas por diseño. Una sola calificación por candidato.
export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  const found = await getCandidateByToken(params.token);
  if (!found) return NextResponse.json({ error: "Token inválido" }, { status: 404 });
  const { process: proc, candidate } = found;
  if (!proc.acBlueprint?.approved) return NextResponse.json({ error: "Ejercicio no disponible" }, { status: 400 });
  if (candidate.acResult) return NextResponse.json({ error: "Ya completado" }, { status: 409 });
  const spent = spendExhausted(candidate.spend, "ac");
  if (spent) return spent;

  const body = await readJsonCapped(req, LIMITS.acBodyBytes);
  if (!body.ok) return body.res;
  const checked = validateAcCapture(body.data, proc.acBlueprint);
  if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 });
  const captura: AcCapture = { ...checked.value, submittedAt: new Date().toISOString() };

  const over = await claimSpend(candidate.id, "ac");
  if (over) return over;

  // 1) Captura primero (suspender el juicio). Si no se pudo guardar, aún no se gastó: se devuelve el intento.
  try {
    await saveAcResult(candidate.id, { captura });
  } catch (e) {
    await releaseSpend(candidate.id, "ac");
    throw e;
  }
  // 2) Calificación (insumo para el psicólogo)
  const calificacion = await scoreAc(proc.acBlueprint, captura);
  await saveAcResult(candidate.id, { captura, calificacion });
  return NextResponse.json({ ok: true });
}
