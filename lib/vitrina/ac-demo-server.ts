// Parte de servidor del demo en vivo del Assessment Center (FF_VITRINA_AC_DEMO).
// La propuesta de puntajes gasta IA, así que solo existe fuera de la demo pública, con IA
// configurada y si quien llama presenta la clave de sesión guiada (la misma VITRINA_VOZ_KEY
// que abre la llamada de voz). Sin eso, el demo funciona igual pero sin propuesta de IA.
import { createHash, timingSafeEqual } from "crypto";
import { FLAGS } from "@/lib/flags";
import { aiEnabled } from "@/lib/ai";

const secret = () => (process.env.VITRINA_VOZ_KEY ?? "").trim();

export function acDemoEnabled(): boolean {
  return FLAGS.vitrina && FLAGS.vitrinaAcDemo;
}

export function acDemoIaConfigured(): boolean {
  return acDemoEnabled() && secret().length >= 12 && aiEnabled();
}

export function acDemoKeyOk(k: unknown): boolean {
  if (FLAGS.vitrinaSinClave) return acDemoIaConfigured();
  if (!acDemoIaConfigured() || typeof k !== "string" || !k) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(k), h(secret()));
}
