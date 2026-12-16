// Llamada de voz en vivo de la vitrina (FF_VITRINA). Gasta créditos de ElevenLabs y de IA,
// así que solo existe si el despliegue define VITRINA_VOZ_KEY y quien llama la presenta.
// En la demo pública (DEMO_MODE=1) no existe: ahí la voz y la IA siguen apagadas.
import { createHash, timingSafeEqual } from "crypto";
import { FLAGS } from "@/lib/flags";
import { voiceEnabled } from "@/lib/voice/elevenlabs";

const secret = () => (process.env.VITRINA_VOZ_KEY ?? "").trim();

export function vozLiveConfigured(): boolean {
  return FLAGS.vitrina && secret().length >= 12 && voiceEnabled();
}

export function vozKeyOk(k: unknown): boolean {
  if (FLAGS.vitrinaSinClave) return vozLiveConfigured();
  if (!vozLiveConfigured() || typeof k !== "string" || !k) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(k), h(secret()));
}
