// Selector de store. La app siempre importa desde "@/lib/store" sin saber qué hay debajo.
//  1) DEMO_MODE=1 → fixtures sintéticos de solo lectura (lib/store/demo.ts). Gana SIEMPRE,
//     aunque existan las variables de Supabase: la demo nunca lee la base real.
//  2) Si hay credenciales de Supabase → Supabase.
//  3) Si no → archivo local (.data/db.json).
// Migrar entre 2 y 3 = solo definir (o quitar) las variables de entorno.
import type { StoreApi } from "./types";
import * as fileStore from "./file";
import * as supabaseStore from "./supabase";
import { demoStore } from "./demo";
import { demoModeActive } from "../demo/mode";

const demo = demoModeActive(process.env);
const useSupabase = !demo && !!(
  process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL
);

if (demo && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_URL)) {
  console.warn("[store] DEMO_MODE=1: se ignoran las variables de Supabase; solo se sirven datos sintéticos.");
}

const impl: StoreApi = demo ? demoStore : useSupabase ? supabaseStore : fileStore;

export const backend: "demo" | "supabase" | "file" = demo ? "demo" : useSupabase ? "supabase" : "file";

export const listProcesses = impl.listProcesses;
export const getProcess = impl.getProcess;
export const createProcess = impl.createProcess;
export const saveReference = impl.saveReference;
export const reopenCandidate = impl.reopenCandidate;
export const clearReopened = impl.clearReopened;
export const addCandidate = impl.addCandidate;
export const getCandidateByToken = impl.getCandidateByToken;
export const getCandidate = impl.getCandidate;
export const saveResult = impl.saveResult;
export const saveDosReport = impl.saveDosReport;
export const saveAcBlueprint = impl.saveAcBlueprint;
export const saveAcResult = impl.saveAcResult;
export const saveCv = impl.saveCv;
export const saveVoiceBlueprint = impl.saveVoiceBlueprint;
export const saveVoiceResult = impl.saveVoiceResult;
export const saveBigFive = impl.saveBigFive;
export const saveProcessTests = impl.saveProcessTests;
