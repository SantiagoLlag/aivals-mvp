// Arma, a partir de los fixtures sintéticos, lo que muestra cada demo de la vitrina.
// Todo lo que aquí se calcula es determinista; los textos de IA se toman tal cual del fixture.
import { muestra } from "./data";
import { competencyNombre, triangular } from "@/lib/insights/triangulation";
import { CV_DIMENSIONS } from "@/lib/cv/rubric";
import { BIGFIVE_FACTORS, BIGFIVE_FACTOR_LABELS } from "@/lib/bigfive/types";
import { vozStats } from "@/lib/insights/voice";
import type { AcItem, CvDemoProps, HumanDemoProps, MetodoPanel, VozScore } from "@/components/vitrina/demos";

const DISC_N: Record<string, string> = { D: "Dominancia", I: "Influencia", S: "Estabilidad", C: "Cumplimiento" };
const VAL_N: Record<string, string> = { T: "Teórico", E: "Económico", A: "Estético", S: "Social", P: "Político", R: "Regulatorio" };
const PEN_N: Record<string, string> = { A: "Análisis", V: "Visión", I: "Intuición", L: "Lógica" };
const r0 = (n: number) => Math.round(n);

// Secciones "## Título" del markdown de la interpretación.
function secciones(md: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const block of md.split(/^## /m).slice(1)) {
    const nl = block.indexOf("\n");
    out[block.slice(0, nl).trim()] = block.slice(nl + 1).trim();
  }
  return out;
}

export function humanProps(): HumanDemoProps {
  const { proc, cand } = muestra();
  const r = cand.result!;
  const s = secciones(cand.dosReport?.markdown ?? "");
  return {
    perfiles: r.disc.profiles,
    ideal: proc.reference?.discIdeal ?? {},
    valores: r.valores.scores,
    pensante: r.pensante.scores,
    lectura: { disc: s["Síntesis"] ?? "", valores: s["Motivadores"] ?? "", pensante: s["Estilo de pensamiento"] ?? "" },
    preguntas: (s["Para la entrevista"] ?? "").split("\n").map((l) => l.replace(/^\d+\.\s*/, "").trim()).filter(Boolean),
  };
}

export function bigFiveProps(): { scores: Record<string, number>; cruce: string } {
  const { cand } = muestra();
  const bf = cand.bigFive!.result.scores;
  const d = cand.result!.disc.profiles[cand.result!.disc.interpretedProfile];
  const lado = (v: number) => (v >= 60 ? "en nivel alto" : v <= 40 ? "en nivel bajo" : "en nivel medio");
  const cruce =
    `Extraversión ${lado(bf.E)} (${r0(bf.E)}) junto a Influencia ${lado(d.I)} en DISC (${r0(d.I)}). ` +
    `Responsabilidad ${lado(bf.C)} (${r0(bf.C)}) junto a Cumplimiento ${lado(d.C)} en DISC (${r0(d.C)}). ` +
    `Cuando dos instrumentos distintos apuntan al mismo lado, la lectura gana respaldo; cuando difieren, es tema de entrevista.`;
  return { scores: bf, cruce };
}

export function acItems(): AcItem[] {
  const { proc, cand } = muestra();
  const bp = proc.acBlueprint!;
  const cap = cand.acResult!.captura;
  const cal = cand.acResult!.calificacion?.porCompetencia ?? [];
  const toScore = (p: (typeof cal)[number]) => ({ competencia: competencyNombre(p.competency), score: p.score, rationale: p.rationale, evidence: p.evidence });
  const charola: AcItem[] = bp.charola.items.map((it) => {
    const resp = cap.charola.find((c) => c.itemId === it.id);
    const text = resp?.rationale ?? "";
    return {
      id: it.id, tipo: "Charola", titulo: it.asunto, de: it.de, cuerpo: it.cuerpo, accion: resp?.accion, respuesta: text,
      scores: cal.filter((p) => p.exercise === "charola" && p.evidence.some((e) => text.includes(e))).map(toScore),
    };
  });
  const casos: AcItem[] = bp.sjt.escenarios.map((sc) => {
    const text = cap.sjt.find((c) => c.scenarioId === sc.id)?.respuesta ?? "";
    return {
      id: sc.id, tipo: "Caso", titulo: sc.situacion, cuerpo: `${sc.situacion} ${sc.pregunta}`, respuesta: text,
      scores: cal.filter((p) => p.exercise === "sjt" && p.competency === sc.competencia).map(toScore),
    };
  });
  return [...charola, ...casos];
}

export function cvProps(): CvDemoProps {
  const { cand } = muestra();
  const cv = cand.cv!;
  return {
    cvText: cv.text,
    dims: CV_DIMENSIONS.map((d) => {
      const s = cv.isolated?.dimensions.find((x) => x.key === d.key);
      return { key: d.key, name: d.name, weight: d.weight, score: s?.score ?? 0, note: s?.note ?? "", evidence: s?.evidence ?? [] };
    }),
    congruencias: cv.integrated?.congruencias ?? [],
    discrepancias: cv.integrated?.discrepancias ?? [],
    explorar: cv.integrated?.explorarEnEntrevista ?? [],
  };
}

export function vozProps() {
  const { proc, cand } = muestra();
  const bp = proc.voiceBlueprint!;
  const v = cand.voiceResult!;
  const scores: VozScore[] = (v.calificacion?.porCompetencia ?? []).map((p) => ({
    competencia: competencyNombre(p.competency), score: p.score, rationale: p.rationale, evidence: p.evidence,
  }));
  return { contexto: bp.contexto, instrucciones: bp.instrucciones, colaborador: bp.scenario.nombre_colaborador, turnos: v.captura.transcript, scores };
}

export function reporteProps() {
  const { proc, cand } = muestra();
  const r = cand.result!;
  const s = secciones(cand.dosReport?.markdown ?? "");
  const d = r.disc.profiles[r.disc.interpretedProfile];
  const discOrden = (Object.keys(d) as (keyof typeof d)[]).sort((a, b) => d[b] - d[a]);
  const bf = cand.bigFive!.result.scores;
  const bfOrden = [...BIGFIVE_FACTORS].sort((a, b) => bf[b] - bf[a]);
  const ac = cand.acResult!;
  const acCal = [...(ac.calificacion?.porCompetencia ?? [])].sort((a, b) => b.score - a.score);
  const cv = cand.cv!;
  const cvDims = [...(cv.isolated?.dimensions ?? [])].sort((a, b) => b.score - a.score);
  const cvN = (k: string) => CV_DIMENSIONS.find((x) => x.key === k)?.name ?? k;
  const voz = cand.voiceResult!;
  const vozCal = [...(voz.calificacion?.porCompetencia ?? [])].sort((a, b) => b.score - a.score);
  const st = vozStats(voz.captura);
  const dur = voz.captura.durationSecs ?? 0;
  const pen = r.pensante.scores;
  const penOrden = (Object.keys(pen) as (keyof typeof pen)[]).sort((a, b) => pen[b] - pen[a]);
  const ext = <T,>(arr: T[]) => [arr[0], arr[arr.length - 1]] as const;

  const [acAlto, acBajo] = ext(acCal);
  const [cvAlto, cvBajo] = ext(cvDims);
  const [vzAlto, vzBajo] = ext(vozCal);

  const metodos: MetodoPanel[] = [
    {
      key: "human", nombre: "HUMAN", href: "/vitrina/human",
      titular: `${DISC_N[discOrden[0]]} y ${DISC_N[discOrden[1]]} altas; ${DISC_N[discOrden[3]]} baja`,
      evidencia: [
        `Conducta bajo presión: ${discOrden.map((k) => `${DISC_N[k]} ${r0(d[k])}`).join(" · ")}.`,
        `Valores predominantes: ${r.valores.predominant.map((k) => `${VAL_N[k]} ${r0(r.valores.scores[k])}`).join(" · ")}.`,
        `Pensamiento: ${PEN_N[penOrden[0]]} ${r0(pen[penOrden[0]])} y ${PEN_N[penOrden[1]]} ${r0(pen[penOrden[1]])} por encima de ${PEN_N[penOrden[3]]} ${r0(pen[penOrden[3]])}.`,
      ],
      lectura: s["Síntesis"] ?? "",
    },
    {
      key: "bigfive", nombre: "Big Five", href: "/vitrina/big-five",
      titular: `${BIGFIVE_FACTOR_LABELS[bfOrden[0]].es} alta; ${BIGFIVE_FACTOR_LABELS[bfOrden[4]].es} la más baja`,
      evidencia: bfOrden.map((k) => `${BIGFIVE_FACTOR_LABELS[k].es}: ${r0(bf[k])} de 100.`),
      lectura: "",
    },
    {
      key: "ac", nombre: "Assessment Center", href: "/vitrina/assessment-center",
      titular: `Destaca en ${competencyNombre(acAlto.competency)}; menor en ${competencyNombre(acBajo.competency)}`,
      evidencia: [
        `${ac.captura.charola.length} asuntos de charola y ${ac.captura.sjt.length} casos respondidos.`,
        `Acciones elegidas: ${ac.captura.charola.map((c) => c.accion.toLowerCase()).join(", ")}.`,
        `Más alta: ${competencyNombre(acAlto.competency)} (${acAlto.score} de 5). Más baja: ${competencyNombre(acBajo.competency)} (${acBajo.score} de 5).`,
      ],
      lectura: ac.calificacion?.resumen ?? "",
    },
    {
      key: "cv", nombre: "Análisis de CV", href: "/vitrina/cv",
      titular: `${cvN(cvAlto.key)} con evidencia sólida; ${cvN(cvBajo.key)} la más baja`,
      evidencia: [
        `${cv.chars} caracteres extraídos de ${cv.fileName}.`,
        `Más alta: ${cvN(cvAlto.key)} (${cvAlto.score} de 5). Más baja: ${cvN(cvBajo.key)} (${cvBajo.score} de 5).`,
        ...(cvAlto.evidence[0] ? [`Cita: «${cvAlto.evidence[0]}».`] : []),
      ],
      lectura: cv.isolated?.summary ?? "",
    },
    {
      key: "voz", nombre: "Role-play por voz", href: "/vitrina/role-play",
      titular: `Destaca en ${competencyNombre(vzAlto.competency)}; menor en ${competencyNombre(vzBajo.competency)}`,
      evidencia: [
        `Llamada de ${Math.floor(dur / 60)} min ${dur % 60} s con ${voz.captura.transcript.length} turnos.`,
        `La candidata hizo ${st.preguntas} preguntas y habló el ${st.pctUser}% de las palabras.`,
        `Más alta: ${competencyNombre(vzAlto.competency)} (${vzAlto.score} de 5). Más baja: ${competencyNombre(vzBajo.competency)} (${vzBajo.score} de 5).`,
      ],
      lectura: voz.calificacion?.resumen ?? "",
    },
  ];

  const tri = triangular(cand);
  const NOMBRE: Record<string, string> = { ac: "Assessment Center", cv: "Análisis de CV", voz: "Role-play por voz" };
  return {
    nombre: cand.name,
    puesto: proc.name,
    fecha: cand.completedAt ?? cand.createdAt,
    fortalezas: cv.isolated?.strengths ?? [],
    vigilar: [...(cv.isolated?.gaps ?? []), ...(cv.isolated?.flags ?? [])],
    explorar: [...(cv.integrated?.explorarEnEntrevista ?? []), ...(s["Para la entrevista"] ?? "").split("\n").map((l) => l.replace(/^\d+\.\s*/, "").trim()).filter(Boolean).slice(0, 1)],
    metodos,
    agregados: tri.escalables.map((e) => ({ key: e.metodo, label: NOMBRE[e.metodo], value: e.score })),
    rango: tri.convergenciaGlobal?.rango ?? null,
    brechas: tri.divergenciasGlobales.map((g) => `${NOMBRE[g.a]} (${g.scoreA}) y ${NOMBRE[g.b]} (${g.scoreB}) difieren ${g.diff} puntos.`),
    congruencias: cv.integrated?.congruencias ?? [],
    discrepancias: cv.integrated?.discrepancias ?? [],
  };
}
