// Entrevistadora por voz de la vitrina (FF_VITRINA_ENTREVISTA). Una agente de ElevenLabs conduce
// una entrevista conductual por competencias para un puesto de muestra y, al colgar, otro modelo
// propone una lectura de la evidencia. Quien entrevista nunca califica; quien decide es la evaluadora.
// No lee ni guarda datos de candidatos: los puestos son ficticios y viven en este archivo.
import { ask, aiEnabled } from "@/lib/ai";
import { extractJson } from "@/lib/voice/ai";
import { assertNotDemo } from "@/lib/demo/mode";
import { FLAGS } from "@/lib/flags";
import { vozLiveConfigured } from "@/lib/vitrina/voz";
import type { TranscriptTurn } from "@/lib/voice/types";

export const ENTREVISTADORA = "Ana";

// Agente privado (exige URL firmada), así que su id no es un secreto. Se puede cambiar por despliegue.
const AGENT_DEFAULT = "agent_4301m9ej4e1eec288sc90we0k31y";
const agentId = () => (process.env.VITRINA_ENTREVISTA_AGENT_ID ?? "").trim() || AGENT_DEFAULT;

export interface Competencia { key: string; nombre: string; busca: string }
export interface PuestoEntrevista {
  slug: string;
  puesto: string;
  empresa: string; // como se dice en voz alta, después de "en"
  empresaCorta: string;
  contexto: string;
  competencias: Competencia[];
}

export const PUESTOS: PuestoEntrevista[] = [
  {
    slug: "ventas",
    puesto: "Gerente de Ventas Regional",
    empresa: "Distribuidora Ejemplo, una distribuidora de abarrotes y productos de limpieza",
    empresaCorta: "Distribuidora Ejemplo (ficticia)",
    contexto:
      "Lidera a ocho ejecutivos de cuenta y dos supervisores de ruta en la zona Bajío. Responde por la cuota trimestral, la cartera de clientes mayoristas y el pronóstico mensual. La empresa quiere mejorar el servicio al cliente y bajar la rotación del equipo comercial.",
    competencias: [
      { key: "resultados", nombre: "Orientación a resultados", busca: "Cómo persigue una meta comercial difícil y qué hace cuando va por debajo de la cuota." },
      { key: "liderazgo", nombre: "Liderazgo de equipo", busca: "Cómo desarrolla, exige y retiene a su gente." },
      { key: "negociacion", nombre: "Negociación", busca: "Cómo prepara y cierra un acuerdo con un cliente grande sin regalar margen." },
      { key: "conflicto", nombre: "Manejo de conflictos", busca: "Cómo enfrenta un desacuerdo serio con un colaborador o con otra área." },
    ],
  },
  {
    slug: "rh",
    puesto: "Coordinadora de Recursos Humanos",
    empresa: "Manufacturas Modelo, una planta de autopartes con cuatrocientos colaboradores",
    empresaCorta: "Manufacturas Modelo (ficticia)",
    contexto:
      "Coordina reclutamiento, capacitación y relaciones laborales de una planta con tres turnos. Reporta a la gerencia de planta. Los retos del año son la rotación del personal operativo y formar a los supervisores como líderes.",
    competencias: [
      { key: "criterio", nombre: "Criterio y toma de decisiones", busca: "Cómo decide cuando la política y el caso concreto chocan." },
      { key: "influencia", nombre: "Influencia sin autoridad", busca: "Cómo logra que un gerente de línea adopte una práctica que no quería." },
      { key: "conflicto", nombre: "Manejo de conflictos", busca: "Cómo interviene en un conflicto entre un supervisor y su equipo." },
      { key: "confidencialidad", nombre: "Integridad y confidencialidad", busca: "Cómo maneja información sensible bajo presión." },
    ],
  },
  {
    slug: "servicio",
    puesto: "Supervisora de Atención a Clientes",
    empresa: "Servicios Muestra, un centro de contacto de una aseguradora",
    empresaCorta: "Servicios Muestra (ficticia)",
    contexto:
      "Supervisa a quince asesores telefónicos en un turno. Responde por la satisfacción del cliente, el tiempo de respuesta y la calidad de las llamadas. Es el primer puesto de mando para la mayoría de quienes lo ocupan.",
    competencias: [
      { key: "servicio", nombre: "Orientación al cliente", busca: "Cómo resuelve el caso de un cliente molesto cuando el proceso no ayuda." },
      { key: "retro", nombre: "Retroalimentación al equipo", busca: "Cómo corrige a un asesor con bajo desempeño." },
      { key: "presion", nombre: "Trabajo bajo presión", busca: "Cómo prioriza cuando sube el volumen y falta gente." },
      { key: "mejora", nombre: "Mejora continua", busca: "Qué cambió en un proceso por iniciativa propia y con qué resultado." },
    ],
  },
];

export const puestoBySlug = (slug: unknown) => PUESTOS.find((p) => p.slug === slug) ?? PUESTOS[0];

export function entrevistaLiveConfigured(): boolean {
  return FLAGS.vitrinaEntrevista && vozLiveConfigured();
}

export function variablesDeLlamada(p: PuestoEntrevista, nombre: string): Record<string, string> {
  return {
    saludo: nombre ? `Hola, ${nombre}` : "Hola",
    puesto: p.puesto,
    empresa: p.empresa,
    contexto_puesto: p.contexto,
    competencias: p.competencias.map((c, i) => `${i + 1}. ${c.nombre}: ${c.busca}`).join("\n"),
  };
}

// URL firmada de la agente entrevistadora (distinta de la agente del role-play del producto).
export async function signedUrlEntrevista(): Promise<string> {
  assertNotDemo("la voz (ElevenLabs)");
  const res = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${agentId()}`, {
    headers: { "xi-api-key": (process.env.ELEVENLABS_API_KEY ?? "").trim() },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`get-signed-url ${res.status}: ${await res.text()}`);
  return (await res.json()).signed_url as string;
}

// ----------------------------------------------------------------- Lectura de la evidencia
export interface LecturaEntrevista {
  calificado: boolean;
  resumen: string;
  scores: { competencia: string; score: number; rationale: string; evidence: string[]; star?: { s: boolean; a: boolean; r: boolean } }[];
  pendientes: string[];
}

const SYSTEM = () => `Eres una psicóloga organizacional experta en entrevista conductual por competencias. Te entrego la
TRANSCRIPCIÓN de una entrevista por voz: una entrevistadora virtual (turnos "ENTREVISTADORA") y una persona
candidata (turnos "CANDIDATA"). Valoras SOLO la evidencia conductual que dio la persona candidata.
Escala por competencia, según la calidad de la evidencia (método STAR):
5 = ejemplo real y específico, con situación, acción propia y resultado medible, de complejidad acorde al puesto.
4 = ejemplo real y específico al que le falta un elemento menor (por ejemplo, el resultado sin cifra).
3 = ejemplo real pero incompleto: no queda claro qué hizo la persona o qué resultado hubo.
2 = respuesta general u opinión, sin un caso concreto.
1 = sin evidencia, respuesta hipotética o la competencia no se alcanzó a explorar.
Reglas: cita SIEMPRE frases textuales de los turnos CANDIDATA como evidencia (cópialas tal cual). Si no hay evidencia,
pon score 1, evidencia vacía y dilo. No penalices muletillas, acento ni errores de transcripción. No recomiendes
contratar ni descartar: eres insumo para la evaluadora, nunca un veredicto. Redacta en español de México
y en tercera persona ("la persona candidata").
Responde SOLO con JSON válido (sin fences, sin saltos de línea dentro de los valores):
{
  "porCompetencia": [ { "competency": "key", "score": 1-5, "evidence": ["cita textual", ...], "rationale": "1-2 frases"${FLAGS.vitrinaEntrevistaVisual ? ', "star": { "s": true|false, "a": true|false, "r": true|false } (si en las respuestas hubo una situación concreta, una acción propia y un resultado)' : ""} } ],
  "resumen": "2-4 líneas sobre la calidad de la evidencia obtenida, sin veredicto",
  "pendientes": ["2 a 4 preguntas concretas que la evaluadora debería hacer en su propia entrevista"]
}`;

export async function leerEntrevista(p: PuestoEntrevista, transcript: TranscriptTurn[]): Promise<LecturaEntrevista> {
  const vacio = (resumen: string): LecturaEntrevista => ({ calificado: false, resumen, scores: [], pendientes: [] });
  if (!aiEnabled()) return vacio("La lectura de la evidencia requiere IA y no está activa en este despliegue.");
  const comps = p.competencias.map((c) => `- ${c.key}: ${c.nombre}. ${c.busca}`).join("\n");
  const conv = transcript.map((t) => `${t.role === "user" ? "CANDIDATA" : "ENTREVISTADORA"}: ${t.text}`).join("\n");
  const user = `PUESTO: ${p.puesto} en ${p.empresa}.\nCONTEXTO: ${p.contexto}\n\nCOMPETENCIAS (usa estas keys, en este orden):\n${comps}\n\nTRANSCRIPCIÓN:\n${conv}`;
  try {
    const j = extractJson(await ask(SYSTEM(), user, 3000));
    if (!j) throw new Error("no json");
    const by = new Map<string, any>((j.porCompetencia ?? []).map((x: any) => [x.competency, x]));
    return {
      calificado: true,
      resumen: typeof j.resumen === "string" ? j.resumen : "",
      scores: p.competencias.map((c) => {
        const x = by.get(c.key);
        return {
          competencia: c.nombre,
          score: Math.max(1, Math.min(5, Math.round(Number(x?.score)) || 1)),
          rationale: typeof x?.rationale === "string" ? x.rationale : "No se obtuvo evidencia de esta competencia.",
          evidence: Array.isArray(x?.evidence) ? x.evidence.filter((e: unknown) => typeof e === "string") : [],
          ...(FLAGS.vitrinaEntrevistaVisual && x?.star && typeof x.star === "object"
            ? { star: { s: x.star.s === true, a: x.star.a === true, r: x.star.r === true } }
            : {}),
        };
      }),
      pendientes: Array.isArray(j.pendientes) ? j.pendientes.filter((e: unknown) => typeof e === "string").slice(0, 4) : [],
    };
  } catch (e) {
    console.error("[VITRINA] leerEntrevista:", e);
    return vacio(FLAGS.vitrinaEntrevistaVisual ? "No se pudo generar la lectura de la evidencia. La transcripción completa se puede descargar." : "No se pudo generar la lectura de la evidencia. La transcripción está completa arriba.");
  }
}
