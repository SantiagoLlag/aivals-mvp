// Store de la demo pública (DEMO_MODE=1). Cumple StoreApi sobre lib/demo/fixtures.json:
// datos SINTÉTICOS versionados en el repo y empaquetados en el build (no lee disco ni red).
//
//  - Lecturas: copias profundas de los fixtures (nada que una página haga las altera).
//  - getCandidateByToken: siempre undefined. En la demo ningún token abre el flujo del
//    candidato (que además está cerrado en app/test/[token]/layout.tsx y en cada ruta).
//  - Escrituras: lanzan DemoReadOnlyError. Las rutas ya responden 403 antes de llegar aquí.
import type { DB, Process, Candidate } from "../types";
import type { StoreApi } from "./types";
import { DemoReadOnlyError } from "../demo/mode";
import fixtures from "../demo/fixtures.json";

const DATA = fixtures as unknown as DB;

const clone = <T>(x: T): T => structuredClone(x);
const readOnly = (what: string) => async (): Promise<never> => {
  throw new DemoReadOnlyError(what);
};

function findCandidate(id: string): { process: Process; candidate: Candidate } | undefined {
  for (const p of DATA.processes) {
    const c = p.candidates.find((c) => c.id === id);
    if (c) return clone({ process: p, candidate: c });
  }
  return undefined;
}

export const demoStore: StoreApi = {
  async listProcesses() {
    return clone(DATA.processes).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async getProcess(id) {
    const p = DATA.processes.find((p) => p.id === id);
    return p ? clone(p) : undefined;
  },
  async getCandidate(id) {
    return findCandidate(id);
  },
  async getCandidateByToken() {
    return undefined;
  },
  createProcess: readOnly("crear procesos"),
  saveReference: readOnly("editar el perfil de referencia"),
  reopenCandidate: readOnly("reabrir actividades"),
  clearReopened: readOnly("reabrir actividades"),
  addCandidate: readOnly("agregar candidatos"),
  saveResult: readOnly("guardar resultados"),
  saveDosReport: readOnly("guardar la interpretación"),
  saveAcBlueprint: readOnly("guardar el Assessment Center"),
  saveAcResult: readOnly("guardar el Assessment Center"),
  saveCv: readOnly("guardar el CV"),
  saveVoiceBlueprint: readOnly("guardar el role-play por voz"),
  saveVoiceResult: readOnly("guardar el role-play por voz"),
  saveBigFive: readOnly("guardar el Big Five"),
  saveProcessTests: readOnly("cambiar la batería de tests"),
};
