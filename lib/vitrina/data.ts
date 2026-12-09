// Datos de muestra de la vitrina: SIEMPRE los fixtures sintéticos versionados en el repo
// (lib/demo/fixtures.json), sin importar el modo. La vitrina nunca lee el store real.
import fixtures from "@/lib/demo/fixtures.json";
import type { DB, Process, Candidate } from "@/lib/types";
import { DEMO_FEATURED_CANDIDATE_ID, DEMO_FEATURED_PROCESS_ID } from "@/lib/demo/ids";

export function muestra(): { proc: Process; cand: Candidate } {
  const db = structuredClone(fixtures) as unknown as DB;
  const proc = db.processes.find((p) => p.id === DEMO_FEATURED_PROCESS_ID)!;
  const cand = proc.candidates.find((c) => c.id === DEMO_FEATURED_CANDIDATE_ID)!;
  return { proc, cand };
}

export const MUESTRA_NOTA = "Datos sintéticos. Valeria Muestra es una candidata ficticia a Gerencia de Ventas Regional.";
