import { NextResponse } from "next/server";
import { rejectInDemo } from "@/lib/auth/server";
import { scoreAc } from "@/lib/ac/ai";
import { acDemoEnabled, acDemoKeyOk } from "@/lib/vitrina/ac-demo-server";
import { AC_DEMO_ACCIONES, AC_DEMO_BLUEPRINT, AC_DEMO_MAX_CHARS, AC_DEMO_MIN, AC_DEMO_MOMENTOS, type AcDemoResultado } from "@/lib/vitrina/ac-demo";
import type { AcCapture } from "@/lib/ac/types";

export const maxDuration = 120;

// Propone puntajes para el demo en vivo con la misma rúbrica y el mismo evaluador del producto.
// El ejercicio lo fija el servidor; del navegador solo llegan las respuestas. No guarda nada:
// el resultado vive solo en la pantalla de quien resolvió el ejercicio.
export async function POST(req: Request) {
  const demo = rejectInDemo(); // demo pública: 403, la IA no existe ahí
  if (demo) return demo;
  if (!acDemoEnabled()) return NextResponse.json({ error: "No disponible." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  if (!acDemoKeyOk(body?.k)) return NextResponse.json({ error: "La propuesta de la IA no está disponible en esta sesión." }, { status: 403 });

  const r = body?.respuestas && typeof body.respuestas === "object" ? (body.respuestas as Record<string, unknown>) : {};
  const txt = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, AC_DEMO_MAX_CHARS) : "");
  const pick = (v: unknown, opts: string[]) => (typeof v === "string" && opts.includes(v) ? v : "");
  const captura: AcCapture = { charola: [], sjt: [], submittedAt: new Date().toISOString() };
  for (const it of AC_DEMO_BLUEPRINT.charola.items) {
    const x = (r[it.id] ?? {}) as Record<string, unknown>;
    const rationale = txt(x.texto);
    const accion = pick(x.accion, AC_DEMO_ACCIONES);
    const momento = pick(x.momento, AC_DEMO_MOMENTOS);
    if (rationale.length >= 12 && accion && momento) captura.charola.push({ itemId: it.id, accion: `${accion} (${momento.toLowerCase()})`, rationale });
  }
  for (const s of AC_DEMO_BLUEPRINT.sjt.escenarios) {
    const respuesta = txt(((r[s.id] ?? {}) as Record<string, unknown>).texto);
    if (respuesta.length >= 12) captura.sjt.push({ scenarioId: s.id, respuesta });
  }
  if (captura.charola.length + captura.sjt.length < AC_DEMO_MIN) {
    return NextResponse.json({ error: `Responde al menos ${AC_DEMO_MIN} ejercicios para ver un resultado.` }, { status: 422 });
  }

  // Solo se califican las competencias que tienen ejercicio respondido donde observarse.
  const conCasos = new Set(captura.sjt.map((x) => AC_DEMO_BLUEPRINT.sjt.escenarios.find((s) => s.id === x.scenarioId)!.competencia));
  const soloCasos = ["manejo_conflicto", "integridad_juicio_etico"];
  const keys = AC_DEMO_BLUEPRINT.competencyKeys.filter((k) => !soloCasos.includes(k) || conCasos.has(k));
  const cal = await scoreAc({ ...AC_DEMO_BLUEPRINT, competencyKeys: keys }, captura);
  const valid = new Set(keys);
  const sinEvidencia = (cal.sinEvidencia ?? []).filter((x) => valid.has(x.competency));
  const out: AcDemoResultado = {
    calificado: cal.source === "ai" && (cal.porCompetencia.length > 0 || sinEvidencia.length > 0),
    resumen: cal.resumen,
    scores: cal.porCompetencia
      .filter((p) => valid.has(p.competency))
      .map((p) => ({ competency: p.competency, exercise: p.exercise, score: p.score, rationale: p.rationale, evidence: p.evidence.filter((e) => typeof e === "string") })),
    ...(sinEvidencia.length ? { sinEvidencia } : {}),
  };
  return NextResponse.json(out);
}
