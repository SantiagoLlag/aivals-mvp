// Genera lib/demo/fixtures.json: los datos SINTÉTICOS de la demo pública (DEMO_MODE=1).
//
//   pnpm demo:fixtures
//
// Todo es ficticio y escrito para la demo: personas, empresas, CVs, respuestas, transcripciones
// e interpretaciones. Nada se copia ni se deriva de datos reales ni de lib/human/data/goldenCase.json.
// Las respuestas HUMAN y Big Five se generan con un RNG con semilla y se califican con los
// motores reales (scoreHuman / scoreBigFive), así que los puntajes del reporte son exactamente
// los que la app calcularía. Los textos "de IA" (interpretación, CV, AC, voz) están escritos a
// mano para mostrar la interfaz; nunca se llamó a un modelo para producirlos.
//
// Es determinista: correrlo dos veces produce el mismo archivo. `pnpm test:demo` verifica que el
// archivo versionado coincide con lo que genera este script.
import { promises as fs } from "fs";
import path from "path";
import discData from "../lib/human/data/disc.json";
import valoresData from "../lib/human/data/valores.json";
import pensanteData from "../lib/human/data/pensante.json";
import bigFiveItems from "../lib/bigfive/data/items.json";
import { scoreHuman } from "../lib/human/motor";
import { interpretDeterministic } from "../lib/human/interpret";
import { scoreBigFive } from "../lib/bigfive/motor";
import { CV_DIMENSIONS } from "../lib/cv/rubric";
import { DEMO_FEATURED_CANDIDATE_ID, DEMO_FEATURED_PROCESS_ID } from "../lib/demo/ids";
import type { DB, Process, Candidate, ReferenceProfile, DosReport } from "../lib/types";
import type { HumanInput, HumanResult, Factor, ValueCode, Style } from "../lib/human/types";
import type { AcBlueprint, AcResult, CharolaResponse, SjtResponse, CompetencyScore } from "../lib/ac/types";
import type { CvData, CvDimensionScore, CvIntegratedEval } from "../lib/cv/types";
import type { VoiceBlueprint, VoiceResult, TranscriptTurn, VoiceCompetencyScore } from "../lib/voice/types";
import type { BigFiveCapture, BigFiveFactor, BigFiveItem } from "../lib/bigfive/types";

export const FIXTURES_PATH = path.join(__dirname, "..", "lib", "demo", "fixtures.json");

// ------------------------------------------------------------------ utilidades deterministas
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick<T>(r: () => number, items: T[], w: (x: T) => number): T {
  const ws = items.map(w);
  let x = r() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) {
    x -= ws[i];
    if (x <= 0) return items[i];
  }
  return items[items.length - 1];
}
const r1 = (n: number) => Math.round(n * 10) / 10;
function check(cond: boolean, msg: string) {
  if (!cond) throw new Error(`Fixture inconsistente: ${msg}`);
}

// Respuestas HUMAN sesgadas hacia un perfil (pesos por factor DISC, valor y estilo).
function humanInput(seed: number, disc: Record<Factor, number>, val: Record<ValueCode, number>, pen: Record<Style, number>): HumanInput {
  const r = rng(seed);
  const d: HumanInput["disc"] = {};
  for (const s of discData.series) {
    const mas = pick(r, s.words.filter((w) => w.factorMas), (w) => disc[w.factorMas as Factor] ** 2);
    const menos = pick(r, s.words.filter((w) => w.factorMenos && w.pos !== mas.pos), (w) => (1 / disc[w.factorMenos as Factor]) ** 2);
    d[String(s.n)] = { mas: mas.pos, menos: menos.pos };
  }
  const v: Record<string, number> = {};
  for (const s of valoresData.series) {
    const ord = s.concepts.map((c) => ({ id: c.id, k: val[c.value as ValueCode] + r() * 2.2 })).sort((a, b) => b.k - a.k);
    ord.forEach((c, i) => (v[c.id] = 6 - i));
  }
  const p: Record<string, number> = {};
  for (const q of pensanteData.groupI.questions) {
    const ord = q.options.map((o) => ({ id: o.id, k: pen[o.style as Style] + r() * 1.5 })).sort((a, b) => b.k - a.k);
    ord.forEach((o, i) => (p[o.id] = pensanteData.groupI.scale[i]));
  }
  for (const it of [...pensanteData.groupII.questions, ...pensanteData.groupIII.questions]) {
    p[it.id] = Math.max(1, Math.min(5, Math.round(pen[it.style as Style] + (r() - 0.5) * 2)));
  }
  return { disc: d, valores: v, pensante: p };
}

// Respuestas Big Five alrededor de una media objetivo (1..5) por factor.
function bigFive(seed: number, target: Record<BigFiveFactor, number>, completedAt: string): BigFiveCapture {
  const r = rng(seed);
  const input: Record<string, number> = {};
  for (const it of bigFiveItems.items as unknown as BigFiveItem[]) {
    const v = Math.max(1, Math.min(5, Math.round(target[it.factor] + (r() - 0.5) * 1.6)));
    input[it.id] = it.key === -1 ? 6 - v : v;
  }
  return { input, result: scoreBigFive(input), completedAt };
}

const sem = (score: number): "verde" | "amarillo" | "rojo" => (score >= 4 ? "verde" : score === 3 ? "amarillo" : "rojo");

function cvOverall(dims: { key: string; score: number }[]): number {
  let total = 0;
  for (const d of CV_DIMENSIONS) total += ((dims.find((x) => x.key === d.key)?.score ?? 3) / 5) * 100 * (d.weight / 100);
  return Math.round(total);
}

const prof = (h: HumanResult) => h.disc.profiles[h.disc.interpretedProfile];
const VAL = valoresData.values as Record<ValueCode, string>;
const STY = pensanteData.styles as Record<Style, string>;

// ------------------------------------------------------------------ proceso 1: ventas
const P1_PUESTO = [
  "Gerente de Ventas Regional (zona Bajío). Lidera a 8 ejecutivos de cuenta y 2 supervisores de ruta.",
  "Responsable de la cuota trimestral de la región, de la cartera de clientes mayoristas y del pronóstico mensual.",
  "Requisitos: 5+ años en ventas B2B, 2+ años liderando equipos, manejo de CRM, negociación con cadenas regionales,",
  "disponibilidad para viajar 40% del tiempo.",
].join(" ");
const P1_EMPRESA = [
  "Distribuidora Ejemplo (empresa ficticia, creada para esta demo). Distribuye abarrotes y productos de limpieza",
  "a tiendas de conveniencia del centro del país. 350 colaboradores. Cultura orientada a metas, con énfasis reciente",
  "en servicio al cliente y en reducir la rotación del equipo comercial.",
].join(" ");

const P1_REFERENCE: ReferenceProfile = {
  source: "ai",
  resumen:
    "Líder comercial que combina empuje por resultados con capacidad para desarrollar a su equipo. Debe sostener la cuota sin desgastar a los ejecutivos y cuidar relaciones de largo plazo con clientes mayoristas.",
  discIdeal: { D: 70, I: 72, S: 40, C: 48 },
  valoresDeseados: ["Económico", "Político", "Social"],
  estiloPensamiento: "Pragmático y orientado a la acción (Lógica + Intuición), con el análisis suficiente para sostener el pronóstico.",
  notas: "Riesgo: perfiles de mucho empuje que presionan sin escuchar elevan la rotación. Explorar cómo maneja el bajo desempeño.",
  raw: "Perfil de referencia sintético escrito para la demo pública (no generado por IA).",
};

const P1_AC: AcBlueprint = {
  generatedBy: "ai",
  generatedAt: "2026-10-06T16:10:00.000Z",
  contextoPuesto:
    "Eres la persona recién nombrada en la Gerencia de Ventas Regional de Distribuidora Ejemplo (empresa ficticia). Es lunes a las 8:00 y tienes 45 minutos antes de la junta con Dirección.",
  charola: {
    instrucciones:
      "Revisa cada mensaje y decide qué harías: responder tú, delegar, escalar a tu jefe, convocar reunión, pedir más información o posponer. Explica brevemente por qué.",
    items: [
      {
        id: "c1",
        asunto: "Cliente mayorista amenaza con pausar pedidos",
        de: "Compras de Cadena Muestra (cliente ficticio)",
        cuerpo: "Tuvimos tres entregas incompletas este mes. Si el jueves vuelve a pasar, pausamos los pedidos de noviembre.",
        competencias: ["priorizacion", "toma_decisiones"],
      },
      {
        id: "c2",
        asunto: "Pronóstico de cierre de mes",
        de: "Dirección Comercial",
        cuerpo: "Necesito el pronóstico ajustado de la región antes de las 12:00 para la junta con Finanzas.",
        competencias: ["planeacion_organizacion", "delegacion"],
      },
      {
        id: "c3",
        asunto: "Dos ejecutivos piden la misma cuenta",
        de: "Supervisión de ruta Norte",
        cuerpo: "Una tienda nueva en el corredor industrial: la contactaron dos ejecutivos y ambos reclaman la comisión.",
        competencias: ["toma_decisiones", "comunicacion_escrita"],
      },
      {
        id: "c4",
        asunto: "Invitación a congreso de proveedores",
        de: "Mercadotecnia",
        cuerpo: "¿Confirmas asistencia al congreso del próximo mes? Necesitamos el nombre de quien irá.",
        competencias: ["priorizacion"],
      },
    ],
  },
  sjt: {
    instrucciones: "Lee cada situación y responde qué harías y cómo lo dirías.",
    escenarios: [
      {
        id: "s1",
        situacion: "Un ejecutivo con buenos resultados históricos lleva dos meses por debajo de cuota y llega tarde a las juntas.",
        pregunta: "¿Cómo abordas la conversación con él?",
        competencia: "manejo_conflicto",
      },
      {
        id: "s2",
        situacion: "Un cliente te ofrece un pedido grande si le das un descuento fuera de política «sin que se entere nadie».",
        pregunta: "¿Qué le respondes?",
        competencia: "integridad_juicio_etico",
      },
      {
        id: "s3",
        situacion: "Una tienda reporta que el ejecutivo asignado no le devuelve las llamadas desde hace una semana.",
        pregunta: "¿Qué haces hoy?",
        competencia: "orientacion_servicio",
      },
    ],
  },
  competencyKeys: [
    "priorizacion", "delegacion", "toma_decisiones", "planeacion_organizacion",
    "comunicacion_escrita", "manejo_conflicto", "integridad_juicio_etico", "orientacion_servicio",
  ],
  approved: true,
  gentzaFiel: false,
};

const P1_VOICE: VoiceBlueprint = {
  generatedBy: "ai",
  generatedAt: "2026-10-06T16:12:00.000Z",
  contexto:
    "Eres jefe o jefa de Ramiro Ejemplo, ejecutivo de cuenta de la ruta Norte. Tienes 10 minutos para una conversación de desempeño.",
  instrucciones: "Conduce la conversación: plantea los hechos, explora qué está pasando y cierra con un plan concreto.",
  scenario: {
    nombre_colaborador: "Ramiro Ejemplo",
    puesto_colaborador: "Ejecutivo de cuenta, ruta Norte",
    historial_desempeno:
      "Cumplió su cuota seis trimestres seguidos. En los últimos dos meses cerró al 71% y al 64%, y tres clientes reportaron visitas canceladas sin aviso.",
    causa_legitima:
      "Su madre está hospitalizada y él la cuida por las tardes; no lo ha dicho por miedo a perder la ruta.",
  },
  competencyKeys: ["coaching", "feedback_asertivo", "manejo_conflicto_ie", "manejo_desempeno", "escucha_activa"],
  approved: true,
  gentzaFiel: false,
};

// ------------------------------------------------------------------ AC: respuestas y calificación
type AcSpec = {
  charola: [string, string, string][]; // itemId, acción, rationale
  sjt: [string, string][];
  scores: [string, "charola" | "sjt", number, string, string[]][]; // competencia, ejercicio, 1-5, rationale, evidencia
  resumen: string;
};
function acResult(spec: AcSpec, submittedAt: string, scoredAt: string): AcResult {
  const charola: CharolaResponse[] = spec.charola.map(([itemId, accion, rationale]) => ({ itemId, accion, rationale }));
  const sjt: SjtResponse[] = spec.sjt.map(([scenarioId, respuesta]) => ({ scenarioId, respuesta }));
  const corpus = [...charola.map((c) => c.rationale), ...sjt.map((s) => s.respuesta)].join("\n");
  const porCompetencia: CompetencyScore[] = spec.scores.map(([competency, exercise, score, rationale, evidence]) => {
    for (const e of evidence) check(corpus.includes(e), `evidencia AC no textual: "${e}"`);
    return { competency, exercise, score, rationale, evidence };
  });
  return {
    captura: { charola, sjt, submittedAt },
    calificacion: {
      source: "ai",
      generatedAt: scoredAt,
      porCompetencia,
      resumen: spec.resumen,
      semaforo: porCompetencia.map((p) => ({ competency: p.competency, color: sem(p.score) })),
    },
  };
}

// ------------------------------------------------------------------ Voz: transcripción y calificación
type VoiceSpec = {
  turns: [("agent" | "user"), string][];
  durationSecs: number;
  criteria: [string, string, string][];
  data: [string, unknown][];
  summary: string;
  scores: [string, number, string, string[]][];
  resumen: string;
};
function voiceResult(id: string, spec: VoiceSpec, submittedAt: string, scoredAt: string): VoiceResult {
  const transcript: TranscriptTurn[] = spec.turns.map(([role, text]) => ({ role, text }));
  const userText = transcript.filter((t) => t.role === "user").map((t) => t.text).join("\n");
  const porCompetencia: VoiceCompetencyScore[] = spec.scores.map(([competency, score, rationale, evidence]) => {
    for (const e of evidence) check(userText.includes(e), `evidencia de voz no textual: "${e}"`);
    return { competency, score, rationale, evidence };
  });
  return {
    captura: {
      conversationId: `demo-conv-${id}`,
      transcript,
      durationSecs: spec.durationSecs,
      analysis: {
        criteria: spec.criteria.map(([cid, result, rationale]) => ({ id: cid, result, rationale })),
        dataCollection: spec.data.map(([key, value]) => ({ key, value })),
        summary: spec.summary,
      },
      submittedAt,
    },
    calificacion: {
      source: "ai",
      generatedAt: scoredAt,
      porCompetencia,
      resumen: spec.resumen,
      semaforo: porCompetencia.map((p) => ({ competency: p.competency, color: sem(p.score) })),
    },
  };
}

// ------------------------------------------------------------------ CV
type CvSpec = {
  fileName: string;
  text: string;
  dims: [string, number, string, string[]][]; // key, 1-5, nota, evidencia
  strengths: string[];
  gaps: string[];
  flags: string[];
  summary: string;
  integrated?: Omit<CvIntegratedEval, "source" | "generatedAt">;
};
function cv(spec: CvSpec, uploadedAt: string, evalAt: string): CvData {
  const dimensions: CvDimensionScore[] = spec.dims.map(([key, score, note, evidence]) => {
    for (const e of evidence) check(spec.text.includes(e), `evidencia de CV no textual: "${e}"`);
    return { key, score, note, evidence };
  });
  check(dimensions.length === CV_DIMENSIONS.length, `CV ${spec.fileName} sin todas las dimensiones`);
  return {
    fileName: spec.fileName,
    uploadedAt,
    text: spec.text,
    chars: spec.text.length,
    isolated: {
      source: "ai",
      generatedAt: evalAt,
      overall: cvOverall(dimensions),
      dimensions,
      strengths: spec.strengths,
      gaps: spec.gaps,
      flags: spec.flags,
      summary: spec.summary,
    },
    integrated: spec.integrated ? { source: "ai", generatedAt: evalAt, ...spec.integrated } : undefined,
  };
}

// ================================================================== candidatos del proceso 1
function valeria(): Candidate {
  const input = humanInput(11, { D: 3, I: 4, S: 1.2, C: 1.3 }, { E: 3, P: 3.2, S: 2.4, T: 1.2, A: 0.6, R: 0.8 }, { A: 3, V: 3.6, I: 4.1, L: 3.4 });
  const result = scoreHuman(input);
  const p = prof(result);
  const v = result.valores.scores;
  const s = result.pensante.scores;
  check(p.I > p.D && p.D > p.C && p.C > p.S, "Valeria debe ser I > D > C > S");
  check(["P", "E", "S"].every((x) => result.valores.predominant.includes(x as ValueCode)), "Valeria: valores P, E, S");
  check(s.I > s.A && s.V > s.A, "Valeria: Intuición y Visión sobre Análisis");

  const dos: DosReport = {
    source: "ai",
    generatedAt: "2026-10-14T18:20:00.000Z",
    markdown: [
      "## Síntesis",
      `Perfil de **influencia con empuje** (I ${r1(p.I)} · D ${r1(p.D)}): persuade, contagia energía y se mueve rápido hacia el resultado. ` +
        `Su S (${r1(p.S)}) y su C (${r1(p.C)}) bajos indican poca tolerancia a la rutina y al detalle: bajo presión tenderá a acelerar y a soltar el seguimiento fino.`,
      "",
      "## Encaje con el puesto",
      `- **A favor:** liderazgo comercial visible, negociación y arranque de iniciativas. Su DISC está cerca del ideal del perfil de referencia (D 70 · I 72).`,
      "- **A vigilar:** la disciplina del pronóstico mensual y del CRM. Conviene que tenga a alguien con perfil C fuerte en su equipo o un tablero que la obligue a revisar los números cada semana.",
      "",
      "## Motivadores",
      `${VAL.P} (${r1(v.P)}) y ${VAL.E} (${r1(v.E)}) predominan: la mueven la influencia y los resultados medibles. ` +
        `${VAL.S} (${r1(v.S)}) también sale ALTO, lo que sugiere interés genuino por desarrollar a su gente; es un buen contrapeso para un rol con rotación alta.`,
      "",
      "## Estilo de pensamiento",
      `Predominan ${STY.I} (${r1(s.I)}) y ${STY.V} (${r1(s.V)}) sobre ${STY.A} (${r1(s.A)}): decide por lectura de personas y de oportunidades más que por análisis detallado.`,
      "",
      "## Para la entrevista",
      "1. Pide un ejemplo de un pronóstico que falló: qué vio tarde y qué cambió después.",
      "2. Explora cómo da seguimiento a acuerdos con su equipo cuando el trimestre ya arrancó.",
      "3. Pregunta por una vez en que tuvo que sostener un «no» con un cliente importante.",
    ].join("\n"),
  };

  return {
    id: DEMO_FEATURED_CANDIDATE_ID,
    processId: DEMO_FEATURED_PROCESS_ID,
    name: "Valeria Muestra Ríos",
    token: "demo-sin-acceso-01",
    status: "completado",
    createdAt: "2026-10-07T15:00:00.000Z",
    completedAt: "2026-10-09T17:42:00.000Z",
    input,
    result,
    dosReport: dos,
    bigFive: bigFive(101, { E: 4.3, A: 3.6, C: 2.9, ES: 3.7, O: 3.8 }, "2026-10-09T18:05:00.000Z"),
    cv: cv(
      {
        fileName: "CV_Valeria_Muestra_ficticio.pdf",
        text: [
          "VALERIA MUESTRA RÍOS — CV sintético para la demo (persona ficticia)",
          "Contacto: correo valeria.muestra@example.com · teléfono 000 000 0000",
          "Resumen: líder comercial con 9 años en ventas B2B de consumo masivo y 4 años a cargo de equipos.",
          "EXPERIENCIA",
          "2021–2026 · Jefa de Ventas Zona Centro · Comercializadora Ficticia del Centro",
          "- Lideró a 6 ejecutivos; la zona pasó de 92% a 108% de cuota anual en 2023.",
          "- Abrió 41 cuentas de tiendas de conveniencia independientes.",
          "- Redujo la rotación del equipo de 38% a 21% con un programa de acompañamiento en ruta.",
          "2017–2021 · Ejecutiva de Cuentas Clave · Abarrotes Ejemplo del Bajío",
          "- Gestionó 12 cuentas mayoristas (cerca del 30% de la venta de la sucursal).",
          "- Negoció acuerdos anuales de exhibición con 3 cadenas regionales.",
          "EDUCACIÓN",
          "Licenciatura en Mercadotecnia · Universidad Ficticia del Centro (2016)",
          "CERTIFICACIONES Y CURSOS",
          "Diplomado en Dirección Comercial (2022) · Curso de negociación (2019)",
          "IDIOMAS",
          "Inglés intermedio (B1)",
          "HERRAMIENTAS",
          "CRM de ventas, hojas de cálculo, tableros de pronóstico.",
        ].join("\n"),
        dims: [
          ["technical", 4, "Maneja CRM y tableros de pronóstico; no menciona certificaciones técnicas.", ["CRM de ventas, hojas de cálculo, tableros de pronóstico."]],
          ["experience", 4, "Experiencia B2B en consumo masivo y 4 años liderando; el puesto pide 2+.", ["Lideró a 6 ejecutivos", "Gestionó 12 cuentas mayoristas"]],
          ["achievement", 5, "Logros cuantificados y relevantes para la región.", ["la zona pasó de 92% a 108% de cuota anual en 2023", "Redujo la rotación del equipo de 38% a 21%"]],
          ["culturalFit", 4, "El foco en retención del equipo coincide con la prioridad actual de la empresa.", ["programa de acompañamiento en ruta"]],
          ["education", 3, "Licenciatura afín; sin posgrado.", ["Licenciatura en Mercadotecnia"]],
          ["presentation", 4, "CV claro y breve, con métricas.", []],
        ],
        strengths: ["Resultados de cuota medibles", "Retención de equipo comercial", "Negociación con cadenas regionales"],
        gaps: ["No muestra experiencia formal con el pronóstico de una región completa", "Inglés intermedio"],
        flags: ["Disponibilidad para viajar 40%: no se menciona"],
        summary:
          "CV sólido para el puesto: experiencia directa en ventas B2B con logros cuantificados y evidencia de desarrollo de equipos. Falta confirmar experiencia con pronóstico regional y disponibilidad para viajar.",
        integrated: {
          congruencias: [
            "I alto (HUMAN) ↔ apertura de 41 cuentas nuevas y acuerdos con cadenas (CV).",
            "Valor Social ALTO ↔ programa de acompañamiento en ruta que bajó la rotación.",
          ],
          discrepancias: [
            "C bajo (HUMAN) frente a un puesto que exige pronóstico mensual: el CV no trae evidencia de disciplina analítica.",
          ],
          compatibilidad: {
            score: 80,
            rationale: "Rasgos y trayectoria apuntan en la misma dirección; el riesgo principal está en el seguimiento de números.",
          },
          explorarEnEntrevista: [
            "Cómo construía el pronóstico en su zona y con qué frecuencia lo revisaba.",
            "Qué hacía cuando un ejecutivo no registraba visitas en el CRM.",
          ],
          summary: "Evidencia y perfil se refuerzan en liderazgo comercial y desarrollo de personas; validar rigor analítico.",
        },
      },
      "2026-10-08T20:10:00.000Z",
      "2026-10-08T20:11:00.000Z"
    ),
    acResult: acResult(
      {
        charola: [
          ["c1", "Responder yo", "Es el cliente más grande de la región y el riesgo es inmediato. Le llamo antes de la junta, reconozco las entregas incompletas y le propongo una entrega de reposición mañana; después reviso con logística qué falló."],
          ["c2", "Delegar", "Le pido a la supervisora Norte que consolide el avance por ejecutivo antes de las 10:30; yo lo reviso y ajusto el escenario antes de enviarlo a Dirección a las 11:45."],
          ["c3", "Convocar reunión", "Junta de 15 minutos hoy con ambos y el supervisor. Defino la regla de asignación por zona y dejo por escrito quién lleva la cuenta para que no se repita."],
          ["c4", "Posponer", "No es urgente ni crítico esta semana; lo reviso el jueves."],
        ],
        sjt: [
          ["s1", "Lo cito en privado. Le digo que valoro su historial y le muestro los dos meses y los retrasos. Le pregunto qué está pasando antes de proponer nada, y acordamos un plan con revisión semanal."],
          ["s2", "Le agradezco el interés, pero no puedo dar un descuento fuera de política. Le ofrezco lo que sí puedo: precio por volumen dentro de la política y un plan de entregas. Informo a mi jefe del ofrecimiento."],
          ["s3", "Llamo hoy a la tienda para disculparme y darle un contacto directo. Después hablo con el ejecutivo para entender qué pasó y fijamos un tiempo máximo de respuesta de 24 horas."],
        ],
        scores: [
          ["priorizacion", "charola", 4, "Atiende primero el riesgo con el cliente mayor y pospone lo no crítico, con criterio explícito.", ["Es el cliente más grande de la región y el riesgo es inmediato"]],
          ["delegacion", "charola", 5, "Delega con persona, plazo y punto de revisión propio.", ["Le pido a la supervisora Norte que consolide el avance por ejecutivo antes de las 10:30"]],
          ["toma_decisiones", "charola", 4, "Decide la regla de asignación y la deja por escrito.", ["Defino la regla de asignación por zona"]],
          ["planeacion_organizacion", "charola", 3, "Ordena bien la mañana, pero el seguimiento explícito aparece solo en dos asuntos.", ["lo reviso el jueves"]],
          ["comunicacion_escrita", "charola", 4, "Mensajes claros y concretos, con tiempos.", ["dejo por escrito quién lleva la cuenta para que no se repita"]],
          ["manejo_conflicto", "sjt", 4, "Reconoce el historial y explora antes de proponer.", ["Le pregunto qué está pasando antes de proponer nada"]],
          ["integridad_juicio_etico", "sjt", 5, "Rechaza la excepción, ofrece una alternativa legítima y transparenta el ofrecimiento.", ["no puedo dar un descuento fuera de política", "Informo a mi jefe del ofrecimiento"]],
          ["orientacion_servicio", "sjt", 4, "Atiende al cliente el mismo día y fija un estándar de respuesta.", ["Llamo hoy a la tienda para disculparme y darle un contacto directo"]],
        ],
        resumen:
          "Desempeño eficiente y consistente. Destaca en delegación e integridad; el área de mejora es formalizar el seguimiento de todos los asuntos.",
      },
      "2026-10-09T16:30:00.000Z",
      "2026-10-09T16:31:00.000Z"
    ),
    voiceResult: voiceResult(
      "valeria",
      {
        durationSecs: 412,
        turns: [
          ["agent", "Hola, ¿querías verme?"],
          ["user", "Sí, Ramiro, gracias por venir. Quiero platicar contigo de los últimos dos meses. Antes que nada: llevas seis trimestres cumpliendo cuota y eso no se me olvida."],
          ["agent", "Ajá… supongo que es por los números."],
          ["user", "En parte. En agosto cerraste al 71% y en septiembre al 64%, y tres clientes me reportaron visitas canceladas sin aviso. Eso no es típico de ti. ¿Qué está pasando?"],
          ["agent", "Nada, ha estado difícil la ruta. La competencia anda agresiva."],
          ["user", "Puede ser. Pero las cancelaciones sin aviso me hacen pensar que hay algo más. No te estoy acusando; quiero entender para ayudarte."],
          ["agent", "…Mi mamá está en el hospital desde hace un mes. La cuido en las tardes. No quería decirlo porque pensé que me iban a quitar la ruta."],
          ["user", "Gracias por contármelo, Ramiro. Lamento mucho lo de tu mamá. Nadie te va a quitar la ruta por eso. Vamos a ver cómo lo resolvemos juntos."],
          ["agent", "¿Y qué hago con las visitas de la tarde?"],
          ["user", "Te propongo esto: por tres semanas concentras tus visitas en la mañana y le pido a Daniela que cubra las cuatro cuentas de la tarde. Tú me avisas un día antes si no llegas, y revisamos el avance cada viernes. ¿Te parece?"],
          ["agent", "Sí, eso me ayudaría mucho."],
          ["user", "Perfecto. El objetivo es que en octubre regreses al menos al 85%. Si algo cambia con tu mamá, me buscas antes, no después."],
        ],
        criteria: [
          ["confronto_con_hechos", "success", "Cita porcentajes y cancelaciones concretas."],
          ["exploro_causa", "success", "Pregunta y sostiene la exploración hasta que aparece la causa."],
          ["mantuvo_compostura", "success", "Tono calmado durante toda la llamada."],
          ["cerro_con_plan", "success", "Plan de tres semanas con revisión los viernes."],
          ["escucha_activa", "success", "Refleja lo que escucha y valida la emoción."],
        ],
        data: [
          ["hechos_citados", true],
          ["exploro_causa_raiz", true],
          ["tono_respetuoso", true],
          ["uso_etiquetas_o_ataques", false],
          ["plan_acordado", true],
          ["compromiso_concreto", "Concentrar visitas en la mañana; avisar un día antes; revisión los viernes"],
          ["colaborador_se_abrio", true],
        ],
        summary: "La jefa plantea los hechos, explora la causa, valida la situación personal y acuerda un plan temporal con revisión semanal.",
        scores: [
          ["coaching", 4, "Explora la causa antes de proponer y construye el plan con el colaborador.", ["¿Qué está pasando?", "Vamos a ver cómo lo resolvemos juntos."]],
          ["feedback_asertivo", 4, "Feedback basado en hechos y sin juicios.", ["En agosto cerraste al 71% y en septiembre al 64%"]],
          ["manejo_conflicto_ie", 4, "Baja la defensa del colaborador al aclarar la intención.", ["No te estoy acusando; quiero entender para ayudarte."]],
          ["manejo_desempeno", 3, "Cierra con meta y revisión semanal, pero la meta queda por debajo del estándar sin acordar cuándo vuelve al 100%.", ["El objetivo es que en octubre regreses al menos al 85%."]],
          ["escucha_activa", 4, "Agradece la apertura y responde a lo que escuchó.", ["Gracias por contármelo, Ramiro."]],
        ],
        resumen: "Conversación de desempeño bien conducida: hechos, exploración y plan. Falta fijar el camino de regreso al estándar completo.",
      },
      "2026-10-09T17:40:00.000Z",
      "2026-10-09T17:41:00.000Z"
    ),
  };
}

function tomas(): Candidate {
  const input = humanInput(23, { D: 1.2, I: 1.3, S: 3.2, C: 4 }, { T: 3.2, R: 3, E: 2, S: 1.5, P: 0.8, A: 0.6 }, { A: 4.2, V: 2.4, I: 2.8, L: 4.1 });
  const result = scoreHuman(input);
  const p = prof(result);
  const v = result.valores.scores;
  const s = result.pensante.scores;
  check(p.C > p.S && p.S > p.I && p.S > p.D, "Tomás debe ser C > S > I, D");
  check(["T", "R"].every((x) => result.valores.predominant.includes(x as ValueCode)), "Tomás: valores T, R");
  check(s.A > s.L && s.L > s.V, "Tomás: Análisis > Lógica > Visión");

  return {
    id: "demo-cand-tomas",
    processId: DEMO_FEATURED_PROCESS_ID,
    name: "Tomás Ejemplo Garza",
    token: "demo-sin-acceso-02",
    status: "completado",
    createdAt: "2026-10-07T15:05:00.000Z",
    completedAt: "2026-10-10T19:15:00.000Z",
    input,
    result,
    dosReport: {
      source: "ai",
      generatedAt: "2026-10-14T18:25:00.000Z",
      markdown: [
        "## Síntesis",
        `Perfil **analítico y estable** (C ${r1(p.C)} · S ${r1(p.S)}): cuidadoso, consistente y apegado al procedimiento. ` +
          `D (${r1(p.D)}) e I (${r1(p.I)}) bajos: evita la confrontación abierta y no busca protagonismo.`,
        "",
        "## Encaje con el puesto",
        "- **A favor:** pronóstico, control de cartera y cumplimiento de políticas comerciales.",
        `- **A vigilar:** el perfil de referencia pide D 70 · I 72. En un rol de liderazgo comercial, su estilo puede leerse como distante con el equipo y poco persuasivo con clientes.`,
        "",
        "## Motivadores",
        `${VAL.T} (${r1(v.T)}) y ${VAL.R} (${r1(v.R)}) predominan: lo mueven entender a fondo y hacer las cosas conforme a la norma. ` +
          `${VAL.P} (${r1(v.P)}) bajo sugiere poco interés por ganar influencia.`,
        "",
        "## Estilo de pensamiento",
        `${STY.A} (${r1(s.A)}) y ${STY.L} (${r1(s.L)}) dominan sobre ${STY.V} (${r1(s.V)}): decide con datos y método; le costará improvisar.`,
        "",
        "## Para la entrevista",
        "1. ¿Cómo condujo la última conversación difícil con alguien de su equipo?",
        "2. ¿Qué hace cuando el dato y la relación con el cliente apuntan en direcciones distintas?",
      ].join("\n"),
    },
    bigFive: bigFive(202, { E: 2.2, A: 3.8, C: 4.5, ES: 3.4, O: 3.3 }, "2026-10-10T19:40:00.000Z"),
    cv: cv(
      {
        fileName: "CV_Tomas_Ejemplo_ficticio.pdf",
        text: [
          "TOMÁS EJEMPLO GARZA — CV sintético para la demo (persona ficticia)",
          "Contacto: correo tomas.ejemplo@example.com · teléfono 000 000 0000",
          "Resumen: analista y coordinador comercial con 8 años en planeación de ventas y control de cartera.",
          "EXPERIENCIA",
          "2020–2026 · Coordinador de Planeación Comercial · Distribuciones Ficticias Norte",
          "- Diseñó el modelo de pronóstico mensual de 4 regiones; error promedio bajó de 14% a 6%.",
          "- Coordinó a 3 analistas y estandarizó el reporte semanal de cartera.",
          "- Implementó el CRM de ventas para 60 usuarios.",
          "2018–2020 · Analista de Ventas · Comercial Ejemplo de Occidente",
          "- Automatizó el cálculo de comisiones; redujo el cierre de nómina comercial de 5 a 2 días.",
          "EDUCACIÓN",
          "Ingeniería Industrial · Instituto Ficticio de Monterrey (2017)",
          "Maestría en Analítica de Negocios · Universidad Ficticia del Norte (2021)",
          "CERTIFICACIONES Y CURSOS",
          "Certificación en administración de CRM (2022) · Curso de SQL (2019)",
          "IDIOMAS",
          "Inglés avanzado (C1)",
        ].join("\n"),
        dims: [
          ["technical", 5, "Dominio de pronóstico, CRM y análisis; certificado.", ["Diseñó el modelo de pronóstico mensual de 4 regiones", "Certificación en administración de CRM"]],
          ["experience", 4, "Experiencia comercial sólida, pero en planeación más que en venta directa o liderazgo de ejecutivos.", ["Coordinó a 3 analistas"]],
          ["achievement", 4, "Logros cuantificados en precisión y eficiencia.", ["error promedio bajó de 14% a 6%"]],
          ["culturalFit", 3, "Encaja con la orientación a metas; poca evidencia de trato con clientes o retención de equipo.", []],
          ["education", 5, "Ingeniería y maestría en analítica.", ["Maestría en Analítica de Negocios"]],
          ["presentation", 5, "CV ordenado, conciso y con métricas.", []],
        ],
        strengths: ["Pronóstico y control de cartera", "Formación analítica", "Implementación de CRM"],
        gaps: ["Sin experiencia liderando ejecutivos de venta", "Sin evidencia de negociación con clientes mayoristas"],
        flags: ["El puesto pide 2+ años liderando equipos de venta; su liderazgo ha sido de analistas"],
        summary:
          "Perfil técnico excelente para la parte analítica del puesto. La duda está en el liderazgo comercial: no hay evidencia de gestión de ejecutivos ni de negociación con clientes.",
        integrated: {
          congruencias: [
            "C alto (HUMAN) ↔ modelo de pronóstico y reducción del error (CV).",
            "Valor Teórico ALTO ↔ maestría en analítica y certificaciones.",
          ],
          discrepancias: [
            "El puesto exige empuje e influencia (D e I altos en el perfil de referencia); HUMAN y CV muestran un estilo analítico y de bajo perfil.",
          ],
          compatibilidad: {
            score: 58,
            rationale: "Muy fuerte en la mitad analítica del rol; débil en la mitad de liderazgo y negociación.",
          },
          explorarEnEntrevista: [
            "Una situación en la que tuvo que convencer a alguien con más jerarquía.",
            "Cómo manejaría a un ejecutivo con buen historial que deja de cumplir.",
          ],
          summary: "Evidencia y rasgos son coherentes entre sí, pero apuntan a un rol de planeación más que de gerencia comercial.",
        },
      },
      "2026-10-10T18:00:00.000Z",
      "2026-10-10T18:01:00.000Z"
    ),
    acResult: acResult(
      {
        charola: [
          ["c1", "Pedir más información", "Antes de comprometer algo necesito ver el reporte de entregas del mes. Le pido a logística el detalle por pedido y respondo al cliente con datos al mediodía."],
          ["c2", "Responder yo", "El pronóstico es mi responsabilidad. Lo armo yo con el reporte del CRM por ejecutivo y lo envío a las 11:30 con dos escenarios."],
          ["c3", "Escalar a mi jefe", "La asignación de cuentas la definió Dirección; prefiero que ellos confirmen el criterio para no generar un precedente."],
          ["c4", "Posponer", "No impacta la cuota del mes."],
        ],
        sjt: [
          ["s1", "Le muestro el reporte de los dos meses y le explico el estándar esperado. Le pido un plan por escrito para el viernes."],
          ["s2", "Le respondo que no es posible. La política de descuentos existe para proteger el margen y no hago excepciones."],
          ["s3", "Reviso el registro de llamadas del ejecutivo y le pido que contacte a la tienda hoy mismo."],
        ],
        scores: [
          ["priorizacion", "charola", 4, "Identifica lo crítico y se da un plazo, aunque retrasa la respuesta al cliente.", ["respondo al cliente con datos al mediodía"]],
          ["delegacion", "charola", 2, "Concentra en sí mismo una tarea que podía delegar con supervisión.", ["Lo armo yo con el reporte del CRM por ejecutivo"]],
          ["toma_decisiones", "charola", 3, "Prefiere trasladar una decisión que le corresponde.", ["prefiero que ellos confirmen el criterio"]],
          ["planeacion_organizacion", "charola", 5, "Plazos claros y entregable con escenarios.", ["lo envío a las 11:30 con dos escenarios"]],
          ["comunicacion_escrita", "charola", 4, "Respuestas ordenadas y precisas.", ["Le pido a logística el detalle por pedido"]],
          ["manejo_conflicto", "sjt", 3, "Plantea el estándar pero no explora la causa.", ["Le pido un plan por escrito para el viernes"]],
          ["integridad_juicio_etico", "sjt", 5, "Rechaza la excepción y explica el porqué.", ["no hago excepciones"]],
          ["orientacion_servicio", "sjt", 3, "Resuelve vía el ejecutivo; no contacta al cliente.", ["le pido que contacte a la tienda hoy mismo"]],
        ],
        resumen: "Fuerte en planeación e integridad; tiende a centralizar y a evitar decisiones con componente interpersonal.",
      },
      "2026-10-10T17:20:00.000Z",
      "2026-10-10T17:21:00.000Z"
    ),
    voiceResult: voiceResult(
      "tomas",
      {
        durationSecs: 236,
        turns: [
          ["agent", "Hola, ¿querías verme?"],
          ["user", "Sí. Ramiro, tus números de los últimos dos meses están en 71% y 64%. Eso está muy por debajo del estándar."],
          ["agent", "Lo sé, ha estado difícil la ruta."],
          ["user", "Todos tienen rutas difíciles. Además hubo tres visitas canceladas sin aviso. Eso es falta de compromiso."],
          ["agent", "No es eso… es que he tenido cosas personales."],
          ["user", "Entiendo, pero los clientes no pueden esperar. Necesito que vuelvas a cumplir tu plan de visitas completo."],
          ["agent", "Voy a intentarlo."],
          ["user", "Te voy a mandar por correo el plan de visitas y lo revisamos a fin de mes. Si no mejora, tendremos que hablar de reasignar cuentas."],
          ["agent", "Está bien."],
        ],
        criteria: [
          ["confronto_con_hechos", "success", "Cita los porcentajes y las cancelaciones."],
          ["exploro_causa", "failure", "El colaborador menciona «cosas personales» y no se explora."],
          ["mantuvo_compostura", "success", "Tono firme, sin elevar la voz."],
          ["cerro_con_plan", "unknown", "Plan unilateral, sin compromiso del colaborador."],
          ["escucha_activa", "failure", "Responde con generalizaciones a lo que dice el colaborador."],
        ],
        data: [
          ["hechos_citados", true],
          ["exploro_causa_raiz", false],
          ["tono_respetuoso", "parcial"],
          ["uso_etiquetas_o_ataques", true],
          ["plan_acordado", false],
          ["compromiso_concreto", ""],
          ["colaborador_se_abrio", false],
        ],
        summary: "El jefe plantea los hechos y el estándar, etiqueta la conducta y cierra con un plan unilateral; la causa de fondo no aparece.",
        scores: [
          ["coaching", 2, "No explora la causa cuando el colaborador la insinúa.", ["Necesito que vuelvas a cumplir tu plan de visitas completo."]],
          ["feedback_asertivo", 2, "Parte de hechos, pero los convierte en una etiqueta personal.", ["Eso es falta de compromiso."]],
          ["manejo_conflicto_ie", 3, "Mantiene la calma, pero invalida la apertura del colaborador.", ["Entiendo, pero los clientes no pueden esperar."]],
          ["manejo_desempeno", 3, "Fija revisión y consecuencia, sin compromisos acordados.", ["lo revisamos a fin de mes"]],
          ["escucha_activa", 2, "Generaliza en lugar de escuchar.", ["Todos tienen rutas difíciles."]],
        ],
        resumen: "Conversación centrada en el estándar, sin exploración. Riesgo de rotación si este estilo se repite con el equipo.",
      },
      "2026-10-10T19:10:00.000Z",
      "2026-10-10T19:11:00.000Z"
    ),
  };
}

function renata(): Candidate {
  const input = humanInput(37, { D: 4.5, I: 2.2, S: 0.9, C: 2 }, { P: 3.4, E: 3.1, T: 2, R: 1.2, S: 0.7, A: 0.6 }, { A: 3.8, V: 3.3, I: 2.2, L: 4 });
  const result = scoreHuman(input);
  const p = prof(result);
  check(p.D > 65 && p.S < 30, "Renata: D alto y S bajo");
  check(["P", "E"].every((x) => result.valores.predominant.includes(x as ValueCode)), "Renata: valores P, E");

  return {
    id: "demo-cand-renata",
    processId: DEMO_FEATURED_PROCESS_ID,
    name: "Renata Prueba Solís",
    token: "demo-sin-acceso-03",
    status: "completado",
    createdAt: "2026-10-07T15:10:00.000Z",
    completedAt: "2026-10-11T16:02:00.000Z",
    input,
    result,
    // Interpretación SIN IA: el texto determinista del manual que la app usa cuando no hay IA.
    dosReport: { source: "deterministic", generatedAt: "2026-10-14T18:30:00.000Z", markdown: interpretDeterministic(result) },
    cv: cv(
      {
        fileName: "CV_Renata_Prueba_ficticio.pdf",
        text: [
          "RENATA PRUEBA SOLÍS — CV sintético para la demo (persona ficticia)",
          "Contacto: correo renata.prueba@example.com · teléfono 000 000 0000",
          "Resumen: gerente de ventas con 11 años en distribución y 6 años dirigiendo equipos de ruta.",
          "EXPERIENCIA",
          "2019–2026 · Gerente de Ventas · Distribuidora Muestra del Golfo",
          "- Dirigió a 12 ejecutivos y 3 supervisores; creció la venta regional 22% en dos años.",
          "- Renegoció condiciones con 5 cadenas regionales.",
          "2015–2019 · Supervisora de Ruta · Abarrotes Ficticios del Sur",
          "- Coordinó 4 rutas y 9 vendedores.",
          "EDUCACIÓN",
          "Licenciatura en Administración · Universidad Ficticia del Golfo (2014)",
          "CERTIFICACIONES Y CURSOS",
          "Curso de finanzas para gerentes (2020)",
          "IDIOMAS",
          "Inglés básico",
        ].join("\n"),
        dims: [
          ["technical", 4, "Domina la operación comercial; poca mención de herramientas.", ["Renegoció condiciones con 5 cadenas regionales"]],
          ["experience", 5, "Experiencia directa y más amplia que la requerida.", ["Dirigió a 12 ejecutivos y 3 supervisores"]],
          ["achievement", 4, "Crecimiento cuantificado.", ["creció la venta regional 22% en dos años"]],
          ["culturalFit", 2, "No hay evidencia de foco en servicio ni en retención, prioridades actuales de la empresa.", []],
          ["education", 4, "Licenciatura afín y formación financiera.", ["Licenciatura en Administración", "Curso de finanzas para gerentes"]],
          ["presentation", 3, "Claro, pero escueto en logros de los últimos años.", []],
        ],
        strengths: ["Experiencia de gerencia comercial", "Crecimiento de venta", "Negociación con cadenas"],
        gaps: ["Sin evidencia de desarrollo de equipo o retención", "Inglés básico"],
        flags: ["Ajuste cultural por confirmar: la empresa prioriza servicio y retención"],
        summary:
          "Trayectoria muy alineada en resultados y experiencia; el CV no muestra cómo desarrolla a su gente, que es la prioridad actual de la empresa.",
      },
      "2026-10-11T15:30:00.000Z",
      "2026-10-11T15:31:00.000Z"
    ),
    acResult: acResult(
      {
        charola: [
          ["c1", "Responder yo", "Llamo de inmediato y le garantizo la reposición en 24 horas. Si logística no puede, uso el inventario de la ruta Sur."],
          ["c2", "Responder yo", "Lo hago yo en 20 minutos; conozco los números mejor que nadie."],
          ["c3", "Responder yo", "Decido yo: la cuenta es para quien la abrió. Se los comunico por mensaje y sigo."],
          ["c4", "Delegar", "Que vaya el supervisor Sur y me haga un resumen."],
        ],
        sjt: [
          ["s1", "Le digo directo que dos meses abajo no son aceptables y que tiene 30 días para regresar a cuota."],
          ["s2", "No. Y le aviso que si insiste lo reporto."],
          ["s3", "Reasigno la tienda a otro ejecutivo hoy y le llamo al cliente para confirmarlo."],
        ],
        scores: [
          ["priorizacion", "charola", 5, "Ataca primero el riesgo mayor y prevé un plan alterno.", ["Llamo de inmediato y le garantizo la reposición en 24 horas"]],
          ["delegacion", "charola", 3, "Delega lo menor; retiene lo que podría delegar con supervisión.", ["Que vaya el supervisor Sur y me haga un resumen"]],
          ["toma_decisiones", "charola", 5, "Decide rápido y con un criterio claro.", ["Decido yo: la cuenta es para quien la abrió"]],
          ["planeacion_organizacion", "charola", 4, "Anticipa un plan B operativo.", ["Si logística no puede, uso el inventario de la ruta Sur"]],
          ["comunicacion_escrita", "charola", 3, "Mensajes claros pero escuetos para un tema sensible.", ["Se los comunico por mensaje y sigo"]],
          ["manejo_conflicto", "sjt", 2, "Fija un ultimátum sin explorar la causa.", ["tiene 30 días para regresar a cuota"]],
          ["integridad_juicio_etico", "sjt", 4, "Rechaza la excepción con firmeza.", ["si insiste lo reporto"]],
          ["orientacion_servicio", "sjt", 2, "Resuelve al cliente, pero sin entender qué pasó con el ejecutivo.", ["Reasigno la tienda a otro ejecutivo hoy"]],
        ],
        resumen: "Muy fuerte en decisión y priorización; débil en lo interpersonal. Conviene contrastarlo con el role-play cuando lo complete.",
      },
      "2026-10-11T14:50:00.000Z",
      "2026-10-11T14:51:00.000Z"
    ),
  };
}

const julian: Candidate = {
  id: "demo-cand-julian",
  processId: DEMO_FEATURED_PROCESS_ID,
  name: "Julián Simulado Paz",
  token: "demo-sin-acceso-04",
  status: "pendiente",
  createdAt: "2026-10-12T15:00:00.000Z",
};

// ================================================================== proceso 2: atención a pacientes
function ines(): Candidate {
  const input = humanInput(41, { D: 1.3, I: 2.8, S: 4, C: 2.2 }, { S: 3.5, R: 2.8, T: 2, A: 1.4, E: 1, P: 0.7 }, { A: 2.6, V: 2.9, I: 4.3, L: 3.4 });
  const result = scoreHuman(input);
  const p = prof(result);
  check(p.S > p.I && p.S > p.C && p.D < 30, "Inés: S dominante, D bajo");
  check(result.valores.predominant[0] === "S", "Inés: valor Social primero");
  return {
    id: "demo-cand-ines",
    processId: "demo-proc-atencion",
    name: "Inés Ficticia Lara",
    token: "demo-sin-acceso-05",
    status: "completado",
    createdAt: "2026-10-21T15:00:00.000Z",
    completedAt: "2026-10-23T17:00:00.000Z",
    input,
    result,
    cv: cv(
      {
        fileName: "CV_Ines_Ficticia.pdf",
        text: [
          "INÉS FICTICIA LARA — CV sintético para la demo (persona ficticia)",
          "Contacto: correo ines.ficticia@example.com · teléfono 000 000 0000",
          "EXPERIENCIA",
          "2022–2026 · Supervisora de Recepción · Consultorios Ejemplo",
          "- Supervisó a 5 recepcionistas en dos turnos.",
          "- Redujo el tiempo de espera promedio de 25 a 12 minutos con un nuevo flujo de registro.",
          "2019–2022 · Asesora de Atención Telefónica · Centro de Contacto Muestra",
          "- Atendió un promedio de 60 llamadas diarias con 94% de satisfacción.",
          "EDUCACIÓN",
          "Licenciatura en Psicología · Universidad Ficticia del Valle (2018)",
          "CERTIFICACIONES Y CURSOS",
          "Curso de protección de datos personales en salud (2023)",
          "IDIOMAS",
          "Inglés intermedio",
        ].join("\n"),
        dims: [
          ["technical", 4, "Conoce flujos de registro y protección de datos.", ["Curso de protección de datos personales en salud"]],
          ["experience", 4, "Supervisión directa en un entorno similar.", ["Supervisó a 5 recepcionistas en dos turnos"]],
          ["achievement", 5, "Mejora operativa cuantificada.", ["Redujo el tiempo de espera promedio de 25 a 12 minutos"]],
          ["culturalFit", 5, "Trato y servicio alineados con la cultura de la clínica.", ["94% de satisfacción"]],
          ["education", 4, "Licenciatura afín al trato con personas.", ["Licenciatura en Psicología"]],
          ["presentation", 4, "Claro y breve.", []],
        ],
        strengths: ["Servicio al paciente", "Mejora de tiempos de espera", "Supervisión de turnos"],
        gaps: ["Sin experiencia con asesores telefónicos a su cargo"],
        flags: [],
        summary: "CV muy alineado con el puesto: supervisión en recepción, mejora de tiempos y foco en servicio.",
      },
      "2026-10-23T16:30:00.000Z",
      "2026-10-23T16:31:00.000Z"
    ),
  };
}

const bruno: Candidate = {
  id: "demo-cand-bruno",
  processId: "demo-proc-atencion",
  name: "Bruno Ensayo Vidal",
  token: "demo-sin-acceso-06",
  status: "pendiente",
  createdAt: "2026-10-21T15:05:00.000Z",
};

const P2_AC: AcBlueprint = {
  generatedBy: "ai",
  generatedAt: "2026-10-20T17:00:00.000Z",
  contextoPuesto:
    "Coordinas la recepción de Clínica Muestra (organización ficticia). Es martes a las 7:30 y el turno matutino está por abrir.",
  charola: {
    instrucciones: "Revisa cada mensaje y decide qué harías. Explica brevemente por qué.",
    items: [
      {
        id: "c1",
        asunto: "Falta una recepcionista en el turno matutino",
        de: "Recursos Humanos",
        cuerpo: "Avisó que llega a las 10:00 por un trámite. Hoy hay 48 citas agendadas antes de esa hora.",
        competencias: ["priorizacion", "delegacion"],
      },
      {
        id: "c2",
        asunto: "Queja por expediente entregado a un familiar",
        de: "Dirección Médica",
        cuerpo: "Un paciente reporta que se entregaron sus estudios a un familiar sin autorización.",
        competencias: ["toma_decisiones", "comunicacion_escrita"],
      },
      {
        id: "c3",
        asunto: "Cambio de horario de un especialista",
        de: "Agenda",
        cuerpo: "La especialista de los jueves se mueve a viernes a partir del próximo mes. Hay 30 citas por reagendar.",
        competencias: ["planeacion_organizacion"],
      },
    ],
  },
  sjt: {
    instrucciones: "Lee cada situación y responde qué harías y cómo lo dirías.",
    escenarios: [
      {
        id: "s1",
        situacion: "Un paciente molesto levanta la voz en la sala de espera porque lleva 40 minutos esperando.",
        pregunta: "¿Qué haces en ese momento?",
        competencia: "orientacion_servicio",
      },
      {
        id: "s2",
        situacion: "Dos recepcionistas discuten frente a pacientes por quién cubre la hora de comida.",
        pregunta: "¿Cómo lo manejas?",
        competencia: "manejo_conflicto",
      },
    ],
  },
  competencyKeys: ["priorizacion", "delegacion", "toma_decisiones", "planeacion_organizacion", "comunicacion_escrita", "orientacion_servicio", "manejo_conflicto"],
  approved: false,
  gentzaFiel: false,
};

// ================================================================== ensamblado
export function buildFixtures(): DB & { _aviso: string } {
  const p1: Process = {
    id: DEMO_FEATURED_PROCESS_ID,
    name: "Gerencia de Ventas Regional — Distribuidora Ejemplo (ficticia)",
    createdAt: "2026-10-06T15:00:00.000Z",
    puestoText: P1_PUESTO,
    empresaText: P1_EMPRESA,
    reference: P1_REFERENCE,
    acBlueprint: P1_AC,
    voiceBlueprint: P1_VOICE,
    tests: { human: true, bigfive: true, cv: true, ac: true, voz: true },
    candidates: [valeria(), tomas(), renata(), julian],
  };
  const p2: Process = {
    id: "demo-proc-atencion",
    name: "Coordinación de Atención a Pacientes — Clínica Muestra (ficticia)",
    createdAt: "2026-10-20T15:00:00.000Z",
    puestoText:
      "Coordinador(a) de Atención a Pacientes. Supervisa a 6 recepcionistas y 2 asesores telefónicos en dos turnos. Responsable de tiempos de espera, quejas y agenda de citas. Requisitos: 3+ años en atención al cliente, 1+ año coordinando personas, manejo de agenda electrónica.",
    empresaText:
      "Clínica Muestra (organización ficticia, creada para esta demo). Clínica ambulatoria de especialidades con 120 colaboradores; prioriza el trato cálido y el cumplimiento de protocolos de privacidad.",
    reference: {
      source: "ai",
      resumen: "Coordinación cercana y ordenada: sostiene el trato cálido con pacientes bajo presión y hace cumplir los protocolos de privacidad.",
      discIdeal: { D: 40, I: 62, S: 75, C: 64 },
      valoresDeseados: ["Social", "Regulatorio"],
      estiloPensamiento: "Intuición para leer a las personas, con la lógica suficiente para sostener procesos.",
      notas: "Explorar cómo maneja quejas en público y conflictos entre compañeras.",
      raw: "Perfil de referencia sintético escrito para la demo pública (no generado por IA).",
    },
    acBlueprint: P2_AC,
    tests: { human: true, bigfive: false, cv: true, ac: true, voz: false },
    candidates: [ines(), bruno],
  };
  return {
    _aviso:
      "DATOS SINTÉTICOS para la demo pública de Aivals. Personas, empresas, CVs, respuestas e interpretaciones son ficticios y fueron escritos para la demo. Generado por scripts/build-demo-fixtures.ts; no editar a mano.",
    processes: [p1, p2],
  };
}

export function serializeFixtures(): string {
  return JSON.stringify(buildFixtures(), null, 2) + "\n";
}

// CLI: escribe el archivo (solo si se ejecuta directamente, no al importarlo desde test:demo).
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  fs.writeFile(FIXTURES_PATH, serializeFixtures(), "utf-8").then(() => {
    console.log(`✅ ${path.relative(process.cwd(), FIXTURES_PATH)} escrito`);
  });
}
