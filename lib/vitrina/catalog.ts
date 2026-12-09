// Catálogo de la vitrina de servicios (FF_VITRINA). Texto comercial de cada pieza.
// Regla de contenido: cada pieza cabe en una promesa, tres datos y tres preguntas.

export type PiezaSlug = "human" | "big-five" | "assessment-center" | "cv" | "role-play" | "reporte";
export type Familia = "Evaluación" | "Evaluación y capacitación" | "Entregable";

export interface Pieza {
  slug: PiezaSlug;
  n: string; // numeral romano
  nombre: string;
  corto: string; // etiqueta del nodo
  sub: string; // segunda línea del nodo
  familia: Familia;
  promesa: string;
  resumen: string;
  datos: [string, string][]; // exactamente tres
  responde: string[]; // exactamente tres
  sinIA: string[];
  ia: string[];
  tu: string[];
  capacitacion?: string; // cómo se usa en capacitación, si aplica
}

export const PIEZAS: Pieza[] = [
  {
    slug: "human",
    n: "I",
    nombre: "HUMAN",
    corto: "HUMAN",
    sub: "conducta · valores · pensamiento",
    familia: "Evaluación",
    promesa: "Cómo actúa, qué la mueve y cómo piensa, en una sola aplicación.",
    resumen:
      "Tres instrumentos en un link: estilo de conducta (DISC), motivadores (Valores) y estilo de pensamiento (Proceso Pensante). Los 22 puntajes se calculan con un motor exacto, sin IA.",
    datos: [
      ["Reactivos", "24 + 60 + 60"],
      ["Calificación", "Exacta, sin IA"],
      ["Entrega", "22 puntajes y lectura editable"],
    ],
    responde: [
      "¿Cómo se comporta en lo cotidiano y qué cambia cuando hay presión?",
      "¿Qué la motiva de fondo: resultados, influencia, personas, conocimiento?",
      "¿Decide por análisis, por lógica, por visión o por intuición?",
    ],
    sinIA: ["Calcula los 22 puntajes con las claves del instrumento.", "Marca cuándo un perfil no es interpretable."],
    ia: ["Redacta una primera lectura del perfil.", "Propone preguntas para la entrevista."],
    tu: ["Editas o reescribes la lectura.", "Decides qué pesa para el puesto."],
  },
  {
    slug: "big-five",
    n: "II",
    nombre: "Big Five",
    corto: "Big Five",
    sub: "personalidad · IPIP-50",
    familia: "Evaluación",
    promesa: "Los cinco rasgos de personalidad con mayor respaldo científico.",
    resumen:
      "Cincuenta reactivos de dominio público (IPIP-50) que describen cinco rasgos de 0 a 100. Es descriptivo: sirve para contrastar con HUMAN, nunca como filtro.",
    datos: [
      ["Reactivos", "50"],
      ["Calificación", "Exacta, sin IA"],
      ["Entrega", "5 rasgos de 0 a 100"],
    ],
    responde: [
      "¿Qué tan sociable, cooperativa y organizada se describe a sí misma?",
      "¿Cómo maneja la tensión emocional?",
      "¿Coincide lo que dice de sí con lo que muestran las otras pruebas?",
    ],
    sinIA: ["Suma los reactivos, incluidos los inversos.", "Convierte cada rasgo a una escala de 0 a 100."],
    ia: ["Integra los rasgos a la lectura del perfil.", "Señala coincidencias y diferencias con HUMAN."],
    tu: ["Interpretas el rasgo en el contexto del puesto.", "Decides si amerita explorarse en entrevista."],
  },
  {
    slug: "assessment-center",
    n: "III",
    nombre: "Assessment Center",
    corto: "Assessment Center",
    sub: "charola · casos del puesto",
    familia: "Evaluación y capacitación",
    promesa: "Conducta observada en situaciones del puesto, no opiniones sobre sí misma.",
    resumen:
      "Una bandeja de entrada simulada y casos situacionales escritos para el puesto y la empresa del cliente. Cada respuesta se califica de 1 a 5 por competencia, siempre con la cita que lo sustenta.",
    datos: [
      ["Ejercicios", "Charola y casos"],
      ["Diseño", "A la medida del puesto"],
      ["Entrega", "8 competencias, escala 1 a 5"],
    ],
    responde: [
      "¿Qué atiende primero cuando todo parece urgente?",
      "¿Delega con claridad o se queda con todo?",
      "¿Cómo resuelve un dilema ético o un conflicto con su equipo?",
    ],
    sinIA: ["Guarda cada respuesta palabra por palabra.", "Cuenta acciones: responder, delegar, escalar, posponer."],
    ia: ["Escribe el ejercicio a partir del puesto.", "Propone un puntaje por competencia con su evidencia."],
    tu: ["Apruebas el ejercicio antes de enviarlo.", "Confirmas o corriges cada puntaje."],
    capacitacion: "En capacitación funciona como práctica: el participante resuelve la charola y revisa con su coach cada decisión.",
  },
  {
    slug: "cv",
    n: "IV",
    nombre: "Análisis de CV",
    corto: "Análisis de CV",
    sub: "evidencia contra el puesto",
    familia: "Evaluación",
    promesa: "El CV leído contra el puesto, con cada afirmación ligada a su evidencia.",
    resumen:
      "El candidato sube su CV y se evalúa en seis dimensiones frente al puesto. Después se cruza con HUMAN: qué confirma la trayectoria y qué queda sin evidencia.",
    datos: [
      ["Dimensiones", "6, ponderadas"],
      ["Cruce", "Trayectoria frente a perfil"],
      ["Entrega", "Evidencia y preguntas"],
    ],
    responde: [
      "¿La trayectoria respalda lo que el puesto exige?",
      "¿Los logros están cuantificados o son afirmaciones generales?",
      "¿Qué rasgo del perfil no aparece en la trayectoria?",
    ],
    sinIA: ["Extrae el texto del PDF.", "Conserva la cita exacta de cada evidencia."],
    ia: ["Califica cada dimensión contra el puesto.", "Cruza trayectoria y perfil y propone qué explorar."],
    tu: ["Verificas la evidencia en el CV original.", "Decides qué llevas a la entrevista."],
  },
  {
    slug: "role-play",
    n: "V",
    nombre: "Role-play por voz",
    corto: "Role-play por voz",
    sub: "conversaciones difíciles",
    familia: "Evaluación y capacitación",
    promesa: "Una conversación difícil de verdad, por voz, con retroalimentación al colgar.",
    resumen:
      "La persona habla en vivo con un colaborador simulado que llega a la defensiva. Al colgar, la conversación queda transcrita y calificada en cinco competencias, con las frases que sustentan cada puntaje.",
    datos: [
      ["Formato", "Llamada en vivo"],
      ["Caso", "A la medida del puesto"],
      ["Entrega", "Transcripción y 5 competencias"],
    ],
    responde: [
      "¿Confronta con hechos o con etiquetas?",
      "¿Explora la causa antes de proponer una solución?",
      "¿Cierra con un compromiso concreto y con seguimiento?",
    ],
    sinIA: ["Transcribe la llamada completa.", "Mide turnos, preguntas y duración."],
    ia: ["Actúa al colaborador. Quien actúa nunca califica.", "Otro modelo propone puntajes con citas textuales."],
    tu: ["Lees o escuchas la conversación.", "Confirmas los puntajes y das la retroalimentación."],
    capacitacion: "En capacitación es un simulador: el líder practica la conversación las veces que quiera antes de tenerla con su equipo.",
  },
  {
    slug: "reporte",
    n: "VI",
    nombre: "Reporte integrado",
    corto: "Reporte integrado",
    sub: "todo en una lectura",
    familia: "Entregable",
    promesa: "Todas las pruebas de una persona en una lectura de cinco minutos.",
    resumen:
      "Reúne las piezas en un solo documento: lo esencial primero, el detalle a un clic y la evidencia siempre separada de la interpretación. El dictamen lo escribe la evaluadora.",
    datos: [
      ["Lectura", "Lo esencial en una pantalla"],
      ["Cruce", "Dónde coinciden las pruebas"],
      ["Cierre", "Dictamen de la evaluadora"],
    ],
    responde: [
      "¿Qué muestran las pruebas en conjunto?",
      "¿Dónde coinciden y dónde se contradicen?",
      "¿Qué falta por explorar en la entrevista?",
    ],
    sinIA: ["Compara los métodos con reglas fijas y auditables.", "Marca coincidencias y brechas entre pruebas."],
    ia: ["Redacta la síntesis por método.", "Sugiere preguntas para la entrevista."],
    tu: ["Escribes el dictamen.", "Firmas el reporte que recibe el cliente."],
  },
];

export const piezaBySlug = (slug: string) => PIEZAS.find((p) => p.slug === slug);
