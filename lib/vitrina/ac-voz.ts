// Guías de voz del demo del Assessment Center (FF_VITRINA_AC_VOZ). Dos agentes de ElevenLabs:
// una explica cómo hacer la práctica antes de empezar y otra acompaña la lectura del resultado.
// Ninguna califica ni da veredicto: la IA es insumo y la evaluadora decide.
// Gastan créditos de voz, así que usan la misma llave de sesión guiada que el resto de la vitrina.
import { FLAGS } from "@/lib/flags";
import { assertNotDemo } from "@/lib/demo/mode";
import { vozLiveConfigured } from "@/lib/vitrina/voz";
import { acDemoEnabled } from "@/lib/vitrina/ac-demo-server";
import {
  AC_DEMO_ACCIONES, AC_DEMO_COMPETENCIAS, AC_DEMO_EJERCICIOS, AC_DEMO_MOMENTOS, respondido, type AcDemoRespuestas,
} from "@/lib/vitrina/ac-demo";

export type AcVozTipo = "guia" | "resultados";
export const AC_VOZ_NOMBRES: Record<AcVozTipo, string> = { guia: "Lucía", resultados: "Sofía" };

// Agentes privadas (exigen URL firmada), así que su id no es un secreto. Se pueden cambiar por despliegue.
const AGENTES: Record<AcVozTipo, { env: string; def: string }> = {
  guia: { env: "VITRINA_AC_GUIA_AGENT_ID", def: "agent_5601m9gshjf4feerfvvkpqmzn8z6" },
  resultados: { env: "VITRINA_AC_RESULTADOS_AGENT_ID", def: "agent_2201m9gshkx8ep0bbhe4fg88st81" },
};
const agentId = (t: AcVozTipo) => (process.env[AGENTES[t].env] ?? "").trim() || AGENTES[t].def;

export function acVozConfigured(): boolean {
  return FLAGS.vitrinaAcVoz && acDemoEnabled() && vozLiveConfigured();
}

export async function signedUrlAcVoz(tipo: AcVozTipo): Promise<string> {
  assertNotDemo("la voz (ElevenLabs)");
  const res = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${agentId(tipo)}`, {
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

// Variables de la llamada. Lo que llega del navegador se recorta y se valida contra el ejercicio
// fijo: solo competencias del demo, puntajes de 1 a 5 y texto acotado.
export function variablesAcVoz(tipo: AcVozTipo, nombre: string, respuestas: unknown, resultado: unknown): Record<string, string> {
  const saludo = nombre ? `Hola, ${nombre}` : "Hola";
  if (tipo === "guia") return { saludo };

  const r = (respuestas && typeof respuestas === "object" ? respuestas : {}) as AcDemoRespuestas;
  const hechos = AC_DEMO_EJERCICIOS.filter((e) => {
    const x = r[e.id];
    return !!x && typeof x === "object" && typeof x.texto === "string" && respondido(e, x);
  });
  const mensajes = hechos.filter((e) => e.tipo === "Mensaje");
  const acciones = AC_DEMO_ACCIONES.map((a) => [a, mensajes.filter((e) => r[e.id]?.accion === a).length] as const).filter(([, n]) => n > 0);
  const antes = mensajes.filter((e) => r[e.id]?.momento === AC_DEMO_MOMENTOS[0]).length;
  const hechosTxt = [
    `Respondió ${hechos.length} de ${AC_DEMO_EJERCICIOS.length} ejercicios (${mensajes.length} mensajes y ${hechos.length - mensajes.length} casos).`,
    acciones.length ? `Acciones elegidas: ${acciones.map(([a, n]) => `${a} ${n}`).join(", ")}.` : "",
    mensajes.length ? `Atendió antes de la junta ${antes} de ${mensajes.length} mensajes.` : "",
  ].filter(Boolean).join(" ");

  const res = (resultado && typeof resultado === "object" ? resultado : {}) as { resumen?: unknown; scores?: unknown; sinEvidencia?: unknown };
  const nombres = new Map(AC_DEMO_COMPETENCIAS.map((c) => [c.key, c.nombre]));
  const scores = (Array.isArray(res.scores) ? res.scores : [])
    .filter((s): s is { competency: string; exercise?: unknown; score: number; rationale?: unknown; evidence?: unknown } =>
      !!s && typeof s === "object" && nombres.has((s as { competency?: string }).competency ?? "") && Number.isFinite(Number((s as { score?: unknown }).score)))
    .slice(0, 10);
  const propuestas = scores.map((s) => {
    const n = Math.max(1, Math.min(5, Math.round(Number(s.score))));
    const cita = Array.isArray(s.evidence) ? corta(s.evidence.find((e) => typeof e === "string"), 220) : "";
    return `- ${nombres.get(s.competency)} (${s.exercise === "sjt" ? "en los casos" : "en la charola"}): la IA propone ${n} de 5. Razón: ${corta(s.rationale, 420)}${cita ? ` Cita: «${cita}»` : ""}`;
  });
  for (const s of (Array.isArray(res.sinEvidencia) ? res.sinEvidencia : []).slice(0, 7)) {
    const x = (s ?? {}) as { competency?: string; exercise?: unknown; motivo?: unknown };
    if (!x.competency || !nombres.has(x.competency)) continue;
    propuestas.push(`- ${nombres.get(x.competency)} (${x.exercise === "sjt" ? "en los casos" : "en la charola"}): la IA no propone puntaje por falta de evidencia. Motivo: ${corta(x.motivo, 240)}`);
  }

  return {
    saludo,
    hechos: hechosTxt,
    hay_propuesta: propuestas.length ? "sí" : "no; en esta sesión la evaluadora califica solo con la rúbrica",
    lectura_general: propuestas.length ? corta(res.resumen, 900) || "sin lectura general" : "no hay",
    propuestas: propuestas.length ? propuestas.join("\n") : "no hay propuestas de la IA en esta sesión",
  };
}
