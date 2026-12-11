// Demo en vivo del test HUMAN (FF_VITRINA_HUMAN_DEMO). Tipos compartidos entre el navegador y
// el servidor. Aquí NO hay claves de calificación: el navegador solo recibe los reactivos
// (lib/human/publicTest.ts) y el motor corre en el servidor.

// Lo que manda el navegador: posición elegida por serie DISC, orden de importancia por serie de
// Valores (ids, del más al menos importante) y valor por ítem del Proceso Pensante.
export interface HumanDemoRespuestas {
  disc: Record<string, { mas?: number; menos?: number }>;
  valores: Record<string, string[]>;
  pensante: Record<string, number>;
}

export type Disc4 = { D: number; I: number; S: number; C: number };

// Lo que devuelve el motor, más los textos del manual que corresponden a cada nivel.
export interface HumanDemoResultado {
  disc: {
    perfiles: { observado: Disc4; proyectado: Disc4; bajoPresion: Disc4 };
    interpretado: "bajoPresion" | "proyectado";
    noInterpretable: string | null;
    combinaciones: { par: string; nivel: string; texto: string }[];
  };
  valores: {
    scores: Record<string, number>;
    niveles: Record<string, "ALTO" | "BAJO">;
    predominantes: string[];
    corte: number;
    textos: Record<string, string>;
  };
  pensante: {
    scores: Record<string, number>;
    niveles: Record<string, "BAJO" | "MEDIO" | "ALTO">;
    ejes: { ce: string; id: string };
    cerebroTotal: boolean;
    textos: Record<string, string>;
    ejesTexto: { ce: string; id: string; cerebroTotal: string | null };
  };
}

// Propuesta de la IA. Cada afirmación lleva los datos del motor en que se apoya (etiquetas).
export interface HumanDemoAnalisis {
  sintesis: string;
  conexiones: { titulo: string; texto: string; datos: string[] }[];
  tensiones: { texto: string; datos: string[] }[];
  preguntas: string[];
}

export const DISC_N: Record<string, string> = { D: "Dominancia", I: "Influencia", S: "Estabilidad", C: "Cumplimiento" };
export const VALOR_N: Record<string, string> = { T: "Teórico", E: "Económico", A: "Estético", S: "Social", P: "Político", R: "Regulatorio" };
export const ESTILO_N: Record<string, string> = { A: "Análisis", V: "Visión", I: "Intuición", L: "Lógica" };
export const PERFIL_N: Record<string, string> = { observado: "Observado", proyectado: "Motivado", bajoPresion: "Bajo presión" };
export const LS_HUMAN = "vt_human_demo_v1";
