// Modo demo pública — decisión CENTRAL y PURA (sin Next ni Supabase) para poder probarla con
// `pnpm test:demo`.
//
// Con DEMO_MODE=1 (exactamente "1") la app es una vitrina de solo lectura:
//  - los datos salen SOLO de lib/demo/fixtures.json (sintéticos, versionados en el repo);
//    el store de Supabase y la service role no se usan aunque sus variables existan;
//  - el panel se puede leer sin sesión;
//  - TODA ruta /api responde 403 (no hay escrituras, ni IA, ni voz, ni importación);
//  - el flujo del candidato (/test/<token>) queda cerrado.
//
// Si alguien la prende por error en el proyecto de producción, lo peor que pasa es que se
// sirven datos sintéticos en solo lectura y el flujo del candidato se cierra: los datos reales
// nunca se leen. Sin la variable (o con cualquier otro valor) la app es exactamente la de
// producción con login.
export function demoModeActive(env: Record<string, string | undefined>): boolean {
  return env.DEMO_MODE === "1";
}

export function isDemoMode(): boolean {
  return demoModeActive(process.env);
}

export const DEMO_REFUSAL_MESSAGE = "Demo: datos sintéticos, solo lectura. Esta acción está desactivada.";

export class DemoReadOnlyError extends Error {
  constructor(what: string) {
    super(`Modo demo: ${what} está desactivado (solo lectura, sin servicios externos).`);
    this.name = "DemoReadOnlyError";
  }
}

// Última línea de defensa en los puntos que tocan datos reales o gastan dinero (store de
// Supabase, cliente de IA, ElevenLabs, importación de LinkedIn). Las rutas ya responden 403
// antes de llegar aquí; esto solo garantiza que, aunque una ruta nueva olvide su guardia,
// la llamada falle en vez de salir a la red.
export function assertNotDemo(what: string): void {
  if (isDemoMode()) throw new DemoReadOnlyError(what);
}

// URL pública del despliegue demo (para que /tour de producción enlace a ella). Solo https,
// sin credenciales y sin ruta; cualquier otra cosa se ignora.
export function demoPublicUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return u.origin;
  } catch {
    return null;
  }
}
