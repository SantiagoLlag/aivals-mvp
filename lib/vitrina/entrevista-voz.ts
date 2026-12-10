// Guía de voz del resultado de la entrevistadora (FF_VITRINA_ENTREVISTA_VISUAL). Una agente de
// ElevenLabs explica cómo leer la pantalla de resultados y qué propone la IA por competencia.
// No califica ni da veredicto: la IA es insumo y la evaluadora decide. No es la entrevistadora.
import { FLAGS } from "@/lib/flags";
import { assertNotDemo } from "@/lib/demo/mode";
import { entrevistaLiveConfigured, type PuestoEntrevista } from "@/lib/vitrina/entrevista";

export const ENTREVISTA_VOZ_NOMBRE = "Sofía";

// Agente privada (exige URL firmada), así que su id no es un secreto. Se puede cambiar por despliegue.
const AGENT_DEFAULT = "agent_2401m9gwn2rnfm7r78ndgvtqvvzn";
const agentId = () => (process.env.VITRINA_ENTREVISTA_RESULTADOS_AGENT_ID ?? "").trim() || AGENT_DEFAULT;

export function entrevistaVozConfigured(): boolean {
  return FLAGS.vitrinaEntrevistaVisual && entrevistaLiveConfigured();
}

export async function signedUrlEntrevistaVoz(): Promise<string> {
  assertNotDemo("la voz (ElevenLabs)");
  const res = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${agentId()}`, {
    headers: { "xi-api-key": (process.env.ELEVENLABS_API_KEY ?? "").trim() },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`get-signed-url ${res.status}: ${await res.text()}`);
  return (await res.json()).signed_url as string;
}

const corta = (s: unknown, n: number) => {
  const t = typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const entero = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null;
};

// Variables de la llamada. Lo que llega del navegador se recorta y se valida contra el puesto:
// solo sus competencias, niveles de 1 a 5, cifras acotadas y texto corto.
export function variablesEntrevistaVoz(p: PuestoEntrevista, nombre: string, cifras: unknown, resultado: unknown): Record<string, string> {
  const c = (cifras && typeof cifras === "object" ? cifras : {}) as Record<string, unknown>;
  const seg = entero(c.durationSecs, 0, 3600);
  const resp = entero(c.respuestas, 0, 200);
  const pct = entero(c.pctCandidata, 0, 100);
  const hechos = [
    seg ? `La entrevista duró ${Math.max(1, Math.round(seg / 60))} minutos.` : "",
    resp !== null ? `Dio ${resp} respuestas.` : "",
    pct !== null ? `Habló ${pct} por ciento del total, medido en palabras.` : "",
  ].filter(Boolean).join(" ") || "sin cifras";

  const res = (resultado && typeof resultado === "object" ? resultado : {}) as { resumen?: unknown; scores?: unknown; pendientes?: unknown };
  const validas = new Set(p.competencias.map((x) => x.nombre));
  const siNo = (b: unknown) => (b === true ? "sí" : "no");
  const propuestas = (Array.isArray(res.scores) ? res.scores : [])
    .filter((s): s is { competencia: string; score: unknown; rationale?: unknown; evidence?: unknown; star?: Record<string, unknown> } =>
      !!s && typeof s === "object" && validas.has((s as { competencia?: string }).competencia ?? "") && entero((s as { score?: unknown }).score, 1, 5) !== null)
    .slice(0, p.competencias.length)
    .map((s) => {
      const cita = Array.isArray(s.evidence) ? corta(s.evidence.find((e) => typeof e === "string"), 220) : "";
      const star = s.star && typeof s.star === "object" ? ` Partes del ejemplo: situación ${siNo(s.star.s)}, acción ${siNo(s.star.a)}, resultado ${siNo(s.star.r)}.` : "";
      return `- ${s.competencia}: la IA propone ${entero(s.score, 1, 5)} de 5.${star} Razón: ${corta(s.rationale, 420)}${cita ? ` Cita: «${cita}»` : " Sin cita."}`;
    });
  const pendientes = (Array.isArray(res.pendientes) ? res.pendientes : []).filter((x) => typeof x === "string").slice(0, 4).map((x, i) => `${i + 1}. ${corta(x, 240)}`);

  return {
    saludo: nombre ? `Hola, ${nombre}` : "Hola",
    puesto: p.puesto,
    hechos,
    hay_lectura: propuestas.length ? "sí" : "no; en esta sesión solo está la transcripción descargable",
    lectura_general: propuestas.length ? corta(res.resumen, 900) || "sin lectura general" : "no hay",
    propuestas: propuestas.length ? propuestas.join("\n") : "no hay propuestas de la IA en esta sesión",
    pendientes: pendientes.length ? pendientes.join("\n") : "no hay",
  };
}
