// Banderas de funcionalidad — el MÉTODO DE REVERSIBILIDAD de Aivals.
//
// Cada feature nueva se gatea con una bandera aquí. Para APAGAR una feature sin revertir
// código: define su variable de entorno = "0" en Vercel (Settings → Environment Variables)
// y redeploya. El código vuelve a la ruta anterior al instante. Para reactivarla, pon "1"
// (o borra la variable, que cae al default). Respaldo a nivel código: git revert.
//
// Convención: TODA implementación nueva debe (1) agregar su flag aquí, (2) preservar la ruta
// anterior cuando el flag está apagado, y (3) documentarse en docs/FLAGS.md.
function read(name: string, def: boolean): boolean {
  const v = process.env[name];
  if (v == null || v === "") return def;
  return ["1", "true", "on", "yes", "si", "sí"].includes(v.trim().toLowerCase());
}

export const FLAGS = {
  // Reporte: separa cada vertical en "Evidencia (sin IA)" e "Interpretación (IA)".
  // Apagar con FF_EVIDENCE_BAND=0 → el reporte vuelve EXACTO a como estaba antes.
  evidenceBand: read("FF_EVIDENCE_BAND", true),
  // Panel: botón "Reabrir test" por candidato (limpia la captura de una vertical para rehacerla).
  // Apagar con FF_REABRIR_TEST=0 → desaparece el botón.
  reabrirTest: read("FF_REABRIR_TEST", true),
  // i18n: toggle ES/EN en toda la app (interfaz). Apagar con FF_I18N=0 → siempre español,
  // sin toggle (idéntico a antes de la feature).
  i18n: read("FF_I18N", true),
  // Big Five (IPIP-50) + sección "Batería de tests" (el aplicador elige qué aplicar).
  // Apagar con FF_BIG_FIVE=0 → desaparece el Big Five y el panel de batería; el hub
  // del candidato vuelve a su lógica original.
  bigFive: read("FF_BIG_FIVE", true),
  // AC: opción "Personalizar" la generación (5 preguntas + nota). Apagar con FF_AC_CUSTOMIZE=0
  // → solo queda "Generar con IA" (comportamiento original).
  acCustomize: read("FF_AC_CUSTOMIZE", true),
  // Reporte: síntesis de triangulación multi-método (determinista) al inicio del reporte.
  triangulacion: read("FF_TRIANGULACION", true),
  // Reporte: navegación pegajosa por secciones + portada de impresión.
  reportNav: read("FF_REPORT_NAV", true),
  // Panel del proceso v2: candidatos primero, configuración colapsada + checklist de arranque.
  procesoV2: read("FF_PROCESO_V2", true),
  // Nuevo proceso: importar una vacante desde un link de LinkedIn (prellena el formulario).
  linkedinImport: read("FF_LINKEDIN_IMPORT", true),
  // Vitrina de servicios: /vitrina presenta cada herramienta por separado (evaluaciones y
  // capacitaciones) con datos sintéticos, y en la demo pública pasa a ser la portada.
  // Apagar con FF_VITRINA=0 → /vitrina responde 404 y la app queda idéntica a antes.
  vitrina: read("FF_VITRINA", true),
  // Vitrina: demo en vivo del Assessment Center (/vitrina/assessment-center/demo), donde la
  // visitante resuelve una charola sintética y ve su resultado en tres capas.
  // Apagar con FF_VITRINA_AC_DEMO=0 → la ruta responde 404 y desaparece el botón que lleva a ella.
  vitrinaAcDemo: read("FF_VITRINA_AC_DEMO", true),
  // Vitrina: entrevistadora por voz de demostración en /vitrina/entrevista (requiere FF_VITRINA).
  // Apagar con FF_VITRINA_ENTREVISTA=0 → la página y su API responden 404/403 y desaparece el enlace.
  vitrinaEntrevista: read("FF_VITRINA_ENTREVISTA", true),
  // Vitrina: guías de voz en el demo del Assessment Center (requiere FF_VITRINA_AC_DEMO). Una
  // agente explica cómo hacer la práctica y otra acompaña la lectura del resultado, sin veredicto.
  // Apagar con FF_VITRINA_AC_VOZ=0 → desaparecen las dos llamadas y su API responde 403.
  vitrinaAcVoz: read("FF_VITRINA_AC_VOZ", true),
  // Vitrina: resultado visual de la entrevistadora (cifras, mapa de evidencia, transcripción solo
  // como descarga) y guía de voz que lo explica. Apagar con FF_VITRINA_ENTREVISTA_VISUAL=0 →
  // el resultado vuelve a ser la transcripción completa + la lista de puntajes.
  vitrinaEntrevistaVisual: read("FF_VITRINA_ENTREVISTA_VISUAL", true),
  // AC: calificación v2. La IA lee el texto completo de cada mensaje y el contexto del puesto,
  // califica cada competencia una sola vez en el ejercicio donde se observa y, si no hay
  // conducta citable, la marca "sin evidencia suficiente" en vez de ponerle 1-2.
  // Apagar con FF_AC_SCORING_V2=0 → scoreAc vuelve EXACTO al evaluador anterior.
  acScoringV2: read("FF_AC_SCORING_V2", true),
  // Vitrina: demo en vivo del test HUMAN (/vitrina/human/demo, requiere FF_VITRINA). La visitante
  // responde DISC + Valores + Proceso Pensante, el motor del producto calcula en el servidor y ve
  // sus resultados y su lectura en tres capas. Nada se guarda.
  // Apagar con FF_VITRINA_HUMAN_DEMO=0 → la ruta responde 404, su API 404 y desaparecen los enlaces.
  vitrinaHumanDemo: read("FF_VITRINA_HUMAN_DEMO", true),
  // Vitrina: las llamadas de voz y las lecturas de IA arrancan sin la clave de sesión (?k=...),
  // para cualquiera que abra el sitio. Gasta créditos de ElevenLabs y de IA sin tope por visita.
  // Apagar con FF_VITRINA_SIN_CLAVE=0 → vuelven a exigir VITRINA_VOZ_KEY + ?k=, como antes.
  vitrinaSinClave: read("FF_VITRINA_SIN_CLAVE", true),
};

export type FlagName = keyof typeof FLAGS;
