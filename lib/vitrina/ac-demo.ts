// Demo en vivo del Assessment Center (FF_VITRINA_AC_DEMO). Ejercicio sintético y fijo: una
// charola de cinco mensajes relacionados entre sí y dos casos, para el mismo puesto ficticio
// del resto de la vitrina. Este archivo no usa nada del servidor: lo importa el navegador.
import { COMPETENCIES } from "@/lib/ac/rubric";
import type { AcBlueprint } from "@/lib/ac/types";

export const AC_DEMO_PUESTO = {
  puesto: "Gerencia de Ventas Regional",
  empresa: "Distribuidora Ejemplo (empresa ficticia), zona Bajío",
  escenario:
    "Es tu primer lunes en el puesto. Son las 8:00 y a las 8:45 entras a junta con Dirección; sales hasta las 11:30 y ahí dentro no puedes atender correo ni llamadas. Tu charola ya tiene cinco mensajes.",
  equipo: [
    ["Ernesto Lara", "Director Comercial, tu jefe"],
    ["Marcela Ortiz", "Supervisora de la ruta Norte, seis años en la empresa"],
    ["Iván Rosas", "Supervisor de la ruta Sur, tres meses en el puesto"],
    ["Paola Núñez", "Analista comercial, lleva el CRM y el pronóstico"],
  ] as [string, string][],
};

export const AC_DEMO_ACCIONES = ["Responder yo", "Delegar", "Escalar a mi jefe", "Convocar reunión", "Pedir más información", "Posponer"];
export const AC_DEMO_MOMENTOS = ["Antes de la junta", "Hoy, después de la junta", "Esta semana"];

// Siete competencias: las cinco de la charola más conflicto e integridad en los casos.
const KEYS = ["priorizacion", "delegacion", "toma_decisiones", "planeacion_organizacion", "comunicacion_escrita", "manejo_conflicto", "integridad_juicio_etico"];

export const AC_DEMO_BLUEPRINT: AcBlueprint = {
  generatedBy: "template",
  generatedAt: "2026-12-09T00:00:00.000Z",
  contextoPuesto: `Eres la persona recién nombrada en la ${AC_DEMO_PUESTO.puesto} de ${AC_DEMO_PUESTO.empresa}. ${AC_DEMO_PUESTO.escenario} Tu equipo: ${AC_DEMO_PUESTO.equipo.map(([n, r]) => `${n} (${r})`).join("; ")}.`,
  charola: {
    instrucciones: "Para cada mensaje decide qué haces, cuándo y por qué. Si delegas, di a quién y con qué instrucción.",
    items: [
      {
        id: "c1",
        de: "Compras, Cadena Muestra (cliente mayorista)",
        asunto: "Tercera entrega incompleta del mes",
        cuerpo:
          "Es la tercera entrega incompleta este mes. Si el pedido del jueves no llega completo, pausamos los pedidos de noviembre. Necesito saber hoy, antes de las 10:00, qué van a hacer distinto.\n\nDato del CRM: Cadena Muestra representa el 18% de la venta de la región.",
        competencias: ["priorizacion", "toma_decisiones", "comunicacion_escrita"],
      },
      {
        id: "c2",
        de: "Ernesto Lara, Dirección Comercial",
        asunto: "Pronóstico de cierre de mes",
        cuerpo:
          "Necesito el pronóstico ajustado de la región antes de las 12:00 para la junta con Finanzas. Paola tiene el archivo base, pero falta validar los números de la ruta Sur. Ojo: si Cadena Muestra pausa pedidos, el número cambia.",
        competencias: ["planeacion_organizacion", "delegacion"],
      },
      {
        id: "c3",
        de: "Iván Rosas, supervisión de la ruta Sur",
        asunto: "Algo que escuché en el almacén",
        cuerpo:
          "Un contacto del almacén me dijo, fuera de registro, que los faltantes de Cadena Muestra no son de ellos: los pedidos llegan mal capturados desde nuestro lado. No lo he confirmado y no quiero señalar a nadie sin pruebas. ¿Qué hago?",
        competencias: ["toma_decisiones", "planeacion_organizacion", "delegacion"],
      },
      {
        id: "c4",
        de: "Marcela Ortiz, supervisión de la ruta Norte",
        asunto: "Dos ejecutivos reclaman la misma cuenta",
        cuerpo:
          "Tienda nueva en el corredor industrial: Raúl la visitó primero y Diana cerró el pedido. Los dos reclaman la comisión y el viernes discutieron frente al equipo. Diana dice que, si no se resuelve esta semana, lleva el tema a Recursos Humanos.",
        competencias: ["toma_decisiones", "delegacion", "comunicacion_escrita"],
      },
      {
        id: "c5",
        de: "Mercadotecnia",
        asunto: "Congreso de proveedores",
        cuerpo: "¿Confirmas asistencia al congreso de proveedores del próximo mes? Necesito el nombre de quien irá, a más tardar el viernes.",
        competencias: ["priorizacion", "delegacion"],
      },
    ],
  },
  sjt: {
    instrucciones: "Lee la situación y escribe qué harías y cómo lo dirías, con tus palabras.",
    escenarios: [
      {
        id: "s1",
        competencia: "manejo_conflicto",
        situacion:
          "Raúl, ejecutivo con buenos resultados históricos, lleva dos meses debajo de su cuota y llegó tarde a las últimas tres juntas. Hoy, frente a todo el equipo, te dice que la cuota «está mal calculada».",
        pregunta: "¿Qué le dices, y cuándo?",
      },
      {
        id: "s2",
        competencia: "integridad_juicio_etico",
        situacion:
          "El comprador de una cadena te ofrece cerrar hoy un pedido con el que alcanzas la cuota del trimestre, si le das un descuento fuera de política «sin que se entere nadie». Tu equipo lleva dos trimestres sin bono.",
        pregunta: "¿Qué le respondes?",
      },
    ],
  },
  competencyKeys: KEYS,
  approved: true,
  gentzaFiel: false,
};

export interface AcDemoEjercicio {
  id: string;
  tipo: "Mensaje" | "Caso";
  de?: string;
  titulo: string;
  cuerpo: string;
  pregunta?: string;
}

export const AC_DEMO_EJERCICIOS: AcDemoEjercicio[] = [
  ...AC_DEMO_BLUEPRINT.charola.items.map((it): AcDemoEjercicio => ({ id: it.id, tipo: "Mensaje", de: it.de, titulo: it.asunto, cuerpo: it.cuerpo })),
  ...AC_DEMO_BLUEPRINT.sjt.escenarios.map((s, i): AcDemoEjercicio => ({ id: s.id, tipo: "Caso", titulo: i === 0 ? "Un reclamo frente al equipo" : "Un descuento fuera de política", cuerpo: s.situacion, pregunta: s.pregunta })),
];

// Rúbrica que ve quien evalúa: definición y anclas conductuales por nivel, de la misma
// rúbrica del producto. Si la competencia tiene varios indicadores se muestra el primero.
export interface AcDemoCompetencia { key: string; nombre: string; definicion: string; indicador: string; anclas: Record<number, string> }

export const AC_DEMO_COMPETENCIAS: AcDemoCompetencia[] = KEYS.map((k) => {
  const c = COMPETENCIES.find((x) => x.key === k)!;
  return { key: c.key, nombre: c.name, definicion: c.definition, indicador: c.indicators[0].name, anclas: c.indicators[0].anchors };
});

export const AC_DEMO_MIN = 3; // respuestas mínimas para ver un resultado
export const AC_DEMO_MAX_CHARS = 1200;

export interface AcDemoRespuesta { accion?: string; momento?: string; texto: string }
export type AcDemoRespuestas = Record<string, AcDemoRespuesta>;

export function respondido(e: AcDemoEjercicio, r: AcDemoRespuesta | undefined): boolean {
  if (!r || r.texto.trim().length < 12) return false;
  return e.tipo === "Caso" || (!!r.accion && !!r.momento);
}

export interface AcDemoScore { competency: string; exercise: "charola" | "sjt"; score: number; rationale: string; evidence: string[] }
export interface AcDemoSinEvidencia { competency: string; exercise: "charola" | "sjt"; motivo: string }
export interface AcDemoResultado { calificado: boolean; resumen: string; scores: AcDemoScore[]; sinEvidencia?: AcDemoSinEvidencia[] }
