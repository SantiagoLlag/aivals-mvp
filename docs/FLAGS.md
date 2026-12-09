# Banderas de funcionalidad (reversibilidad)

Aivals usa **feature flags** para que toda implementación nueva sea **100% reversible sin tocar código**.

## Cómo apagar/encender una feature
1. Vercel → proyecto `aivals-mvp` → **Settings → Environment Variables**.
2. Crea/edita la variable de la feature (ver tabla) con valor `0` (apagar) o `1` (encender).
3. **Redeploy** (los cambios de env var solo aplican en un nuevo deploy): Deployments → ⋯ → Redeploy, o un push.

Sin la variable, la feature usa su **default**. En local, agrégala a `.env.local`.

## Convención para cada feature nueva
1. Agregar su flag en `lib/flags.ts`.
2. **Preservar la ruta anterior** cuando el flag está apagado (con el flag en `0`, el comportamiento debe ser idéntico al de antes de la feature).
3. Documentarla aquí.

Respaldo a nivel código: cada feature se entrega en su propio commit → `git revert <commit>` la deshace por completo.

## Flags activas
| Variable (Vercel) | Default | Qué controla | Apagado (`0`) = |
|---|---|---|---|
| `FF_EVIDENCE_BAND` | `1` (on) | En el reporte, separa cada vertical en **Evidencia (sin IA, determinista)** arriba e **Interpretación (IA)** debajo. | El reporte vuelve **exacto** al layout anterior (IA y dato mezclados como hoy). |
| `FF_REABRIR_TEST` | `1` (on) | Botón **"Reabrir test"** por candidato en el panel del proceso: reabre la vertical elegida (HUMAN/CV/AC/Voz) para que el candidato la rehaga. Al reabrir HUMAN se guarda un snapshot de las respuestas previas; al reenviar se **comparan** nuevas vs previas y solo se recalcula lo que cambió (si nada cambió, se **conserva** la interpretación IA previa; si cambió, queda lista para regenerarse). | El botón desaparece; nadie reabre tests, no hay snapshot ni comparación. |
| `FF_LINKEDIN_IMPORT` | `1` (on) | En **Nuevo proceso**, campo para pegar un link de vacante de LinkedIn: el servidor la trae (JSON-LD `JobPosting` público, solo hosts `*.linkedin.com`) y **prellena** puesto/empresa para que el psicólogo revise y cree. No crea nada solo; captura manual como respaldo si LinkedIn bloquea. | Desaparece el campo de importación; el formulario queda idéntico (solo captura manual). |
| `FF_TRIANGULACION` | `1` (on) | Sección **"Triangulación multi-método"** al inicio del reporte: agregados por método lado a lado, convergencias/divergencias deterministas (sin IA) y "explorar en entrevista". | La sección desaparece; el reporte queda idéntico. |
| `FF_REPORT_NAV` | `1` (on) | En el reporte: **navegación pegajosa** por secciones (chips con ancla y estado activo) + **portada de impresión** (candidato, puesto, fecha, disclaimer, firma) al imprimir. | Desaparecen nav y portada; reporte y print quedan idénticos. |
| `FF_PROCESO_V2` | `1` (on) | Página del proceso reestructurada: **checklist de arranque** + **candidatos primero** + configuración colapsada con resúmenes de una línea. | Vuelve el orden original (configuración arriba, candidatos abajo, sin checklist). |
| `FF_AC_CUSTOMIZE` | `1` (on) | En el panel del AC, opción **"Personalizar"** la generación: 5 preguntas de opción múltiple (nivel, enfoque, sector, dificultad, tono) + nota libre (máx 300) que se inyectan al prompt del ejercicio. Se guarda en `acBlueprint.customization`. | Desaparece el botón "Personalizar"; solo queda **"Generar con IA"** (comportamiento original; el endpoint ignora cualquier `customization` que no se envíe desde la UI). |
| `FF_BIG_FIVE` | `1` (on) | Nuevo test **Big Five (IPIP-50)** — motor determinista (suma con reverse-key, 0–100 por rasgo) + runner del candidato + sección en el reporte. Y la sección **"Batería de tests"** en el panel del proceso, donde el aplicador elige qué pruebas aplicar (cada candidato ve solo las activas). Datos en `processes.tests` (jsonb) y `candidates.bigfive` (jsonb). | Desaparece el Big Five y el panel de batería; el hub del candidato vuelve a su **lógica original** (HUMAN/CV siempre, AC/Voz por blueprint). Idéntico a antes de la feature. |
| `FF_I18N` | `1` (on) | Toggle **ES/EN** en el header (todo el proyecto): traduce la **interfaz** (navegación, botones, encabezados, paneles, reporte, comparador, errores + el texto que enmarca los tests). Idioma vía cookie `lang` (default `es`). Los **ítems psicométricos** (DISC/Valores/Pensante) y el **contenido generado por IA** se mantienen en español. | El toggle desaparece y `getLang()` siempre devuelve `es` → la app queda **idéntica** a antes (el primer argumento de `t("es","en")` es el español literal). |
| `FF_VITRINA` | `1` (on) | **Vitrina de servicios** en `/vitrina`: portada con las seis piezas (HUMAN, Big Five, Assessment Center, Análisis de CV, Role-play por voz, Reporte integrado), una página de demo por pieza y un reporte de muestra, todo con los datos sintéticos de `lib/demo/fixtures.json`. En la demo pública (`DEMO_MODE=1`) la portada `/` redirige a `/vitrina` (el panel de ejemplo queda en `/?panel=1`). La llamada de voz en vivo (`/api/vitrina/voz/*`) solo existe fuera de la demo y si el despliegue define `VITRINA_VOZ_KEY` (12+ caracteres); se abre con `/vitrina/role-play?k=<clave>`. Fuera de la demo, `VITRINA_HOME=1` hace que `/` lleve a `/vitrina` (para un dominio dedicado a la vitrina). Diseño en `docs/DESIGN-VITRINA.md`. | `/vitrina` y `/api/vitrina/*` dejan de ser públicas y la sección responde 404; `/` vuelve a ser el panel. App idéntica a antes. |
| `FF_VITRINA_AC_DEMO` | `1` (on) | **Demo en vivo del Assessment Center** en `/vitrina/assessment-center/demo` (requiere `FF_VITRINA`): la visitante resuelve una charola sintética de cinco mensajes y dos casos y ve su resultado en tres capas (evidencia, propuesta de la IA, su dictamen). Nada se guarda. La propuesta de puntajes (`/api/vitrina/ac/score`) usa el mismo evaluador y la misma rúbrica del producto y solo existe fuera de la demo pública, con IA configurada y con la clave `VITRINA_VOZ_KEY` (`?k=<clave>`); sin eso el demo funciona completo y la evaluadora califica con la rúbrica. | La ruta responde 404 y desaparece el botón "Resolver la charola" de la pieza. Vitrina idéntica a antes. |
