// Parte de servidor del demo en vivo del test HUMAN (FF_VITRINA_HUMAN_DEMO).
// - La calificación usa el motor determinista del producto (lib/human/motor.ts) y no gasta nada,
//   así que funciona siempre que la vitrina y el flag estén encendidos. No guarda nada.
// - La lectura de la IA gasta créditos: solo existe fuera de la demo pública, con IA configurada y
//   si quien llama presenta la clave de sesión guiada (la misma VITRINA_VOZ_KEY de las otras demos).
import { createHash, timingSafeEqual } from "crypto";
import { FLAGS } from "@/lib/flags";
import { aiEnabled, ask } from "@/lib/ai";
import { isDemoMode } from "@/lib/demo/mode";
import { scoreHuman } from "@/lib/human/motor";
import discData from "@/lib/human/data/disc.json";
import valoresData from "@/lib/human/data/valores.json";
import pensanteData from "@/lib/human/data/pensante.json";
import type { HumanInput, HumanResult } from "@/lib/human/types";
import {
  DISC_N, ESTILO_N, PERFIL_N, VALOR_N,
  type HumanDemoAnalisis, type HumanDemoRespuestas, type HumanDemoResultado,
} from "./human-demo";

const secret = () => (process.env.VITRINA_VOZ_KEY ?? "").trim();

// En la demo pública (DEMO_MODE=1) toda ruta /api responde 403, así que el demo no existe ahí.
export function humanDemoEnabled(): boolean {
  return FLAGS.vitrina && FLAGS.vitrinaHumanDemo && !isDemoMode();
}

export function humanDemoIaConfigured(): boolean {
  return humanDemoEnabled() && secret().length >= 12 && aiEnabled();
}

export function humanDemoKeyOk(k: unknown): boolean {
  if (FLAGS.vitrinaSinClave) return humanDemoIaConfigured();
  if (!humanDemoIaConfigured() || typeof k !== "string" || !k) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(k), h(secret()));
}

// ---------------------------------------------------------------- entrada
// Valida contra los reactivos del instrumento y arma la entrada del motor. El test debe venir
// completo: los baremos del HUMAN solo tienen sentido con todas las respuestas.
export function toInput(raw: unknown): { input: HumanInput } | { error: string } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<HumanDemoRespuestas>;
  const disc: HumanInput["disc"] = {};
  for (const s of discData.series) {
    const a = (r.disc ?? {})[String(s.n)];
    const ok = (p: unknown) => typeof p === "number" && s.words.some((w) => w.pos === p);
    if (!a || !ok(a.mas) || !ok(a.menos) || a.mas === a.menos) return { error: `Falta el grupo ${s.n} de Conducta.` };
    disc[String(s.n)] = { mas: a.mas!, menos: a.menos! };
  }
  const valores: HumanInput["valores"] = {};
  for (const s of valoresData.series) {
    const order = (r.valores ?? {})[String(s.n)];
    const ids = s.concepts.map((c) => c.id as string);
    if (!Array.isArray(order) || order.length !== ids.length || new Set(order).size !== ids.length || !order.every((id) => ids.includes(id))) {
      return { error: `Falta ordenar el grupo ${s.n} de Motivadores.` };
    }
    order.forEach((id, k) => { valores[id] = ids.length - k; });
  }
  const pensante: HumanInput["pensante"] = {};
  const p = (r.pensante ?? {}) as Record<string, unknown>;
  const groups: { ids: string[]; scale: number[] }[] = [
    { ids: pensanteData.groupI.questions.flatMap((q) => q.options.map((o) => o.id as string)), scale: pensanteData.groupI.scale },
    { ids: pensanteData.groupII.questions.map((q) => q.id as string), scale: pensanteData.groupII.scale },
    { ids: pensanteData.groupIII.questions.map((q) => q.id as string), scale: pensanteData.groupIII.scale },
  ];
  for (const g of groups) {
    for (const id of g.ids) {
      const v = p[id];
      if (typeof v !== "number" || !g.scale.includes(v)) return { error: "Falta calificar algún reactivo de Pensamiento." };
      pensante[id] = v;
    }
  }
  return { input: { disc, valores, pensante } };
}

// ---------------------------------------------------------------- resultado
const VAL_DESC = (valoresData as any).descriptions as Record<string, { ALTO: string; BAJO: string }>;
const PEN_DESC = (pensanteData as any).descriptions as {
  quadrants: Record<string, { ALTO: string; MEDIO: string; BAJO: string }>;
  axes: Record<string, string>;
  cerebroTotal: string;
};
const r1 = (n: number) => Math.round(n * 10) / 10;
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// Quita el encabezado con que el manual abre cada texto ("D/I ALTO. - ", "C=D. - ", "S=D ").
const PREFIJO = /^[DISC]\s*[\/=]\s*[DISC]\s*(?:ALTO|BAJO|MEDIO|INTENSO|IGUALDAD)?\s*\.?\s*-?\s*/i;

export function resultado(res: HumanResult): HumanDemoResultado {
  const v = res.valores;
  const p = res.pensante;
  const ce = p.axes.conceptualVsEspecifico;
  const id = p.axes.izquierdoVsDerecho;
  return {
    disc: {
      perfiles: res.disc.profiles,
      interpretado: res.disc.interpretedProfile,
      noInterpretable: res.disc.notInterpretable ? res.disc.notInterpretableReason : null,
      // El texto del manual empieza con "D/I ALTO. - "; se quita porque la pantalla ya lo dice.
      combinaciones: res.disc.combinations.map((c) => ({ par: c.pair, nivel: c.nivel, texto: c.text.replace(PREFIJO, "") })),
    },
    valores: {
      scores: Object.fromEntries(Object.entries(v.scores).map(([k, x]) => [k, r1(x)])),
      niveles: v.levels,
      predominantes: v.predominant,
      corte: valoresData.cutoff,
      textos: Object.fromEntries(Object.keys(v.scores).map((k) => [k, cap(VAL_DESC?.[k]?.[v.levels[k as keyof typeof v.levels]] ?? "")])),
    },
    pensante: {
      scores: Object.fromEntries(Object.entries(p.scores).map(([k, x]) => [k, r1(x)])),
      niveles: p.levels,
      ejes: { ce, id },
      cerebroTotal: p.cerebroTotal,
      textos: Object.fromEntries(Object.keys(p.scores).map((k) => [k, PEN_DESC?.quadrants?.[k]?.[p.levels[k as keyof typeof p.levels]] ?? ""])),
      ejesTexto: {
        ce: (ce === "CONCEPTUAL" ? PEN_DESC?.axes?.conceptual : ce === "ESPECIFICO" ? PEN_DESC?.axes?.especifico : PEN_DESC?.axes?.balanceCE) ?? "",
        id: (id === "DOMINANTE IZQUIERDO" ? PEN_DESC?.axes?.izquierdo : id === "DOMINANTE DERECHO" ? PEN_DESC?.axes?.derecho : PEN_DESC?.axes?.balanceID) ?? "",
        cerebroTotal: p.cerebroTotal ? PEN_DESC?.cerebroTotal ?? null : null,
      },
    },
  };
}

export function calificar(raw: unknown): { res: HumanResult; out: HumanDemoResultado } | { error: string } {
  const x = toInput(raw);
  if ("error" in x) return x;
  const res = scoreHuman(x.input);
  return { res, out: resultado(res) };
}

// ---------------------------------------------------------------- lectura de la IA
// La IA recibe solo los datos ya calculados, cada uno con una etiqueta, y debe citar las
// etiquetas en que se apoya cada afirmación. El servidor descarta las que no existen.
export function hechos(res: HumanResult): Record<string, string> {
  const H: Record<string, string> = {};
  const prof = res.disc.profiles[res.disc.interpretedProfile];
  const pn = PERFIL_N[res.disc.interpretedProfile];
  (["D", "I", "S", "C"] as const).forEach((f) => { H[`disc_${f}`] = `${DISC_N[f]} ${Math.round(prof[f])} (DISC ${pn.toLowerCase()})`; });
  (["D", "I", "S", "C"] as const).forEach((f) => {
    const o = res.disc.profiles.observado[f];
    const m = res.disc.profiles.proyectado[f];
    const b = res.disc.profiles.bajoPresion[f];
    H[`disc3_${f}`] = `${DISC_N[f]}: observado ${Math.round(o)}, motivado ${Math.round(m)}, bajo presión ${Math.round(b)}`;
  });
  res.disc.combinations.forEach((c) => { H[`combo_${c.pair.replace("/", "")}`] = `Combinación ${c.pair} ${c.nivel.toLowerCase()}`; });
  (Object.keys(res.valores.scores) as (keyof typeof res.valores.scores)[]).forEach((k) => {
    H[`valor_${k}`] = `Valor ${VALOR_N[k]} ${Math.round(res.valores.scores[k])} (${res.valores.levels[k].toLowerCase()}, corte ${valoresData.cutoff})`;
  });
  (Object.keys(res.pensante.scores) as (keyof typeof res.pensante.scores)[]).forEach((k) => {
    H[`estilo_${k}`] = `${ESTILO_N[k]} ${Math.round(res.pensante.scores[k])} (${res.pensante.levels[k].toLowerCase()})`;
  });
  H.eje_ce = `Eje conceptual / específico: ${res.pensante.axes.conceptualVsEspecifico.toLowerCase()}`;
  H.eje_id = `Eje izquierdo / derecho: ${res.pensante.axes.izquierdoVsDerecho.toLowerCase()}`;
  if (res.pensante.cerebroTotal) H.cerebro_total = "Cerebro total (los cuatro estilos arriba de 80)";
  return H;
}

const SYSTEM = `Eres una psicóloga organizacional senior. Lees resultados del test HUMAN (DISC, Valores de Spranger y Proceso Pensante) de una persona que acaba de contestarlo en una demostración y que leerá tu texto.
Te entrego los DATOS ya calculados por un motor exacto, cada uno con su etiqueta, y los textos del manual. No recalculas ni inventas datos: integras.

Reglas:
- Escribe en español, en segunda persona (tú), con frases claras y cortas. Sin jerga sin explicar.
- Cada afirmación se apoya en uno o más datos: cita sus ETIQUETAS exactas en "datos".
- Es autoinforme: describe cómo se ve la persona, no cómo se desempeña. Usa "tiendes a", "probablemente", "vale la pena explorar".
- Sin veredicto: no digas si es apta, buena o mala para algo, no recomiendes contratar, no pongas etiquetas de personalidad ni diagnósticos.
- Si el DISC viene marcado como no interpretable, dilo en la síntesis y no leas el DISC.

Responde SOLO con un objeto JSON válido, sin texto adicional ni fences:
{
  "sintesis": "2 o 3 frases que integran los tres instrumentos",
  "conexiones": [ { "titulo": "4 a 7 palabras", "texto": "1 o 2 frases sobre cómo se combinan dos instrumentos", "datos": ["etiqueta", "etiqueta"] } ],
  "tensiones": [ { "texto": "1 o 2 frases sobre algo que no cuadra o que cambia bajo presión y vale la pena explorar", "datos": ["etiqueta"] } ],
  "preguntas": ["pregunta conductual para una entrevista", "...", "..."]
}
Exactamente 3 conexiones, 1 o 2 tensiones y 3 preguntas.`;

function extractJson(s: string): any | null {
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a === -1 || b === -1) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

export async function analizar(res: HumanResult, out: HumanDemoResultado): Promise<HumanDemoAnalisis | null> {
  const H = hechos(res);
  const user = [
    "DATOS (etiqueta: valor):",
    ...Object.entries(H).map(([k, v]) => `${k}: ${v}`),
    "",
    out.disc.noInterpretable ? `ADVERTENCIA DEL MOTOR: DISC no interpretable. ${out.disc.noInterpretable}` : "DISC interpretable.",
    "",
    "TEXTOS DEL MANUAL (base, no inventes otros):",
    ...out.disc.combinaciones.map((c) => `- DISC ${c.par} ${c.nivel}: ${c.texto}`),
    ...Object.entries(out.valores.textos).map(([k, t]) => `- Valor ${VALOR_N[k]} ${out.valores.niveles[k]}: ${t}`),
    ...Object.entries(out.pensante.textos).map(([k, t]) => `- ${ESTILO_N[k]} ${out.pensante.niveles[k]}: ${t}`),
    `- Eje conceptual/específico: ${out.pensante.ejesTexto.ce}`,
    `- Eje izquierdo/derecho: ${out.pensante.ejesTexto.id}`,
  ].join("\n");
  return parseAnalisis(await ask(SYSTEM, user, 1800), H);
}

// Valida la respuesta de la IA: descarta afirmaciones sin datos citados y etiquetas inventadas.
export function parseAnalisis(raw: string, H: Record<string, string>): HumanDemoAnalisis | null {
  const j = extractJson(raw);
  if (!j || typeof j.sintesis !== "string" || !j.sintesis.trim()) return null;
  const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");
  const datos = (x: unknown) => Array.from(new Set(Array.isArray(x) ? x.map(str).filter((k) => k in H) : [])).map((k) => H[k]);
  const conexiones = (Array.isArray(j.conexiones) ? j.conexiones : [])
    .map((c: any) => ({ titulo: str(c?.titulo), texto: str(c?.texto), datos: datos(c?.datos) }))
    .filter((c: { titulo: string; texto: string; datos: string[] }) => c.texto && c.datos.length > 0)
    .slice(0, 3);
  const tensiones = (Array.isArray(j.tensiones) ? j.tensiones : [])
    .map((c: any) => ({ texto: str(c?.texto), datos: datos(c?.datos) }))
    .filter((c: { texto: string; datos: string[] }) => c.texto && c.datos.length > 0)
    .slice(0, 2);
  const preguntas = (Array.isArray(j.preguntas) ? j.preguntas : []).map(str).filter(Boolean).slice(0, 3);
  return { sintesis: str(j.sintesis), conexiones, tensiones, preguntas };
}
