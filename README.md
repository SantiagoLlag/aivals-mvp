# Aivals — MVP

> **Estado: prototipo (junio–julio 2026), sin desarrollo activo.** Se conserva como muestra de diseño: motor de
> scoring determinista con caso gold, captura separada de calificación y el agente de voz que actúa pero no califica.
> El despliegue público corre en **modo demo** (ver [Demo pública](#demo-pública)): datos sintéticos, solo lectura,
> sin llamadas a IA ni a voz.
>
> **Lo que haría distinto hoy:** evals de los evaluadores IA (casos calificados a ciegas por un psicólogo, umbral de
> acuerdo y estabilidad, corriendo en CI) antes de confiar en un puntaje; salida con esquema validado en lugar de
> parsear JSON y rellenar con defaults; el CV y los transcripts tratados como datos no confiables frente a prompt
> injection; consentimiento y retención de datos del candidato desde el primer día.

Sistema de evaluación de talento para psicología organizacional. La IA **amplifica** al psicólogo
(human-in-the-loop): la IA es insumo, nunca veredicto. Stack: **Next.js (App Router) + Supabase + Claude + ElevenLabs**.

## Verticales de evaluación
- **HUMAN** — test psicométrico propietario (DISC + Valores de Spranger + Proceso Pensante). Motor de scoring **determinista** validado (`pnpm test:motor`).
- **Assessment Center** — Charola/in-basket + SJT (escritos, asíncronos). Calificación ORCSE 1–5 (formato GENTZA).
- **CV / Evidencias** — el candidato sube su CV (PDF); evaluación aislada (rúbrica 6 dimensiones) + integrada con HUMAN (triangulación).
- **Role-play por voz** — conversación en vivo con un agente de ElevenLabs (subordinado defensivo); el transcript se califica con ORCSE.

Evaluadores IA: **UNO** (perfil de referencia del puesto), **DOS** (interpreta HUMAN), **Central** (triangulación CV+HUMAN). El agente de voz **solo actúa**; la calificación corre en este pipeline (actor ≠ juez).

## Variables de entorno (configurar en Vercel → Settings → Environment Variables)
| Variable | Uso | Secreta |
|---|---|---|
| `ANTHROPIC_API_KEY` | Evaluadores IA (Claude) | sí |
| `ANTHROPIC_MODEL` | Modelo (def. `claude-sonnet-4-6`) | — |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase | — |
| `SUPABASE_SERVICE_ROLE_KEY` | Acceso server-side (omite RLS) | sí |
| `ELEVENLABS_API_KEY` | Signed URL + pull del transcript | sí |
| `ELEVENLABS_AGENT_ID` | Agente del role-play por voz | — |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave anon de Supabase: solo valida la sesión del psicólogo (Supabase Auth) | — |
| `RECRUITER_EMAILS` | Correos con acceso al panel, separados por coma. Vacía = nadie entra | — |
| `AUTH_DEV_BYPASS` | Solo local: `1` con `pnpm dev` salta el login (ignorada en producción) | — |
| `DEMO_MODE` | Solo en el proyecto de la demo pública: `1` = datos sintéticos, solo lectura (ver **Demo pública**) | — |
| `DEMO_PUBLIC_URL` | Opcional, en producción: URL `https://` de la demo para que `/tour` enlace a ella | — |

> En producción **Supabase es obligatorio** (el filesystem de Vercel es de solo lectura; el store de archivo solo aplica en local). Si `SUPABASE_SERVICE_ROLE_KEY` está definida, la app usa Supabase automáticamente.

## Acceso
Dos audiencias, y el servidor decide cuál es cuál (ocultar enlaces en la UI no es control de acceso):
- **Candidato** — solo por su link `/test/<token>` (y `/api/test/<token>/…`). El token es la credencial; esas rutas
  solo leen al candidato de ese token y nunca devuelven reportes ni datos de otros candidatos.
- **Psicólogo** — todo lo demás (panel, procesos, reportes, comparador, y las rutas que editan puntajes, borran
  capturas o gastan IA/voz). Requiere sesión de **Supabase Auth** (correo + contraseña) **y** que el correo esté en
  `RECRUITER_EMAILS`. Sin sesión: las páginas redirigen a `/login` y las rutas `/api` responden `401` (`403` si
  la cuenta existe pero no está en la lista). `/tour` es pública (no lee datos).

Cómo se aplica: cada página protegida llama `requireRecruiterPage()` y cada ruta `requireRecruiterApi()`
(`lib/auth/server.ts`); `middleware.ts` repite el corte como segunda capa y refresca la sesión. `pnpm test:auth`
falla si una página o ruta nueva fuera de `/test` no llama a la guardia.

Configurar en Supabase (una vez):
1. **Authentication → Sign In / Providers → Email**: activo. **Desactiva "Allow new users to sign up"** (nadie se
   registra solo; aun así, sin estar en `RECRUITER_EMAILS` no entra).
2. **Authentication → Users → Add user**: crea la cuenta de cada psicólogo (con "Auto confirm").
3. En Vercel: `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Project Settings → API) y `RECRUITER_EMAILS`; redeploy.

Todos los psicólogos de la lista ven todos los procesos (un solo despacho). Separar datos por psicólogo/organización
(`owner_id`/`org_id`) es un paso posterior.

## Demo pública
El despliegue público corre con `DEMO_MODE=1`, para que cualquiera vea el producto real sin cuenta y sin tocar datos ni gastar:

- **Qué muestra**: el panel, dos procesos, seis candidatos, reportes completos (HUMAN, Big Five, CV, Assessment
  Center, role-play por voz, interpretación y triangulación) y el comparador. Todo sale de `lib/demo/fixtures.json`:
  **datos sintéticos** (personas y empresas ficticias) generados por `pnpm demo:fixtures`; los puntajes HUMAN y Big Five
  son los que calculan los motores reales sobre respuestas generadas. Arriba de cada página aparece
  «Demo: datos sintéticos, solo lectura».
- **Qué no hace**: con `DEMO_MODE=1` el store de Supabase y la service role no se usan aunque sus variables existan;
  **toda** ruta `/api` responde `403` (crear, editar, reabrir, IA, CV, voz/ElevenLabs, importar de LinkedIn, login);
  la IA y la voz quedan apagadas en el código aunque haya claves; el flujo del candidato (`/test/<token>`) está cerrado
  (enviar respuestas escribiría datos y el CV, el AC y la voz gastan). Los botones de acción se ven deshabilitados,
  pero el control es el servidor.
- **Cómo se aplica**: `lib/demo/mode.ts` decide (`DEMO_MODE` exactamente `1`); `lib/store/index.ts` elige el store de
  fixtures; `requireRecruiterApi()` responde 403 y las rutas del candidato y de login llaman `rejectInDemo()`;
  `middleware.ts` repite el corte. `pnpm test:demo` llama a **todos** los handlers de `app/api` con `DEMO_MODE=1` y
  credenciales falsas, con la red bloqueada, y falla si alguno no responde 403 o si algo intenta conectarse.
- **Si alguien pone `DEMO_MODE=1` por error en producción**: el sitio muestra los datos sintéticos en solo lectura con
  el banner, el flujo de candidatos se cierra y nada se escribe; los datos reales no se leen. Se corrige quitando la
  variable y redeployando.

Para correrla como un proyecto de Vercel aparte (si algún día vuelve a haber una instancia con datos reales):
1. Vercel → **Add New → Project** → importa este mismo repositorio (p. ej. con el nombre `aivals-demo`).
2. **Environment Variables**: solo `DEMO_MODE` = `1` (Production y Preview). **No** agregues variables de Supabase,
   `ANTHROPIC_API_KEY`, `ELEVENLABS_*` ni `RECRUITER_EMAILS`.
3. Deploy. Comprueba el banner en `/` y que `curl -X POST https://<demo>/api/processes` responde `403`.
4. Si el dominio pide login de Vercel, en **Settings → Deployment Protection** deja Production sin protección.
5. Opcional: en el proyecto de producción define `DEMO_PUBLIC_URL=https://<demo>` y redeploya; `/tour` enlazará el
   reporte, el panel y el formulario a la demo.

Ambos proyectos despliegan desde `main`: cada push actualiza los dos. Para cambiar los datos de la demo, edita
`scripts/build-demo-fixtures.ts` y corre `pnpm demo:fixtures` (`pnpm test:demo` exige que el JSON coincida).

## Notas de despliegue en Vercel
- Varias rutas de IA tardan 30–70 s (calificación AC/CV/voz, generación de casos). Llevan `maxDuration` 60–120 s → requieren **Vercel Pro** (o Fluid Compute). En **Hobby** (límite ~10 s) esas rutas harían timeout.
- El esquema de Supabase ya está migrado (tablas `processes`, `candidates` con columnas JSONB). RLS encendido sin políticas públicas; el acceso es solo server-side con `service_role`.

## Desarrollo local
```bash
pnpm install
cp .env.example .env.local   # y rellena las llaves
pnpm dev                     # http://localhost:3000
pnpm test:motor              # valida el motor HUMAN contra el caso gold-standard
pnpm test:bigfive            # sanity check del motor Big Five
pnpm test:auth               # política de acceso + toda ruta protegida llama a la guardia
pnpm test:demo               # demo pública: fixtures, y todo /api responde 403 sin tocar red ni Supabase
DEMO_MODE=1 pnpm dev         # ver la demo pública en local
```

Sin Supabase (store de archivo) no hay login posible: para usar el panel en local, `AUTH_DEV_BYPASS=1 pnpm dev`.
El atajo solo funciona con `pnpm dev`; en `pnpm build && pnpm start` y en Vercel se ignora.

El motor HUMAN es el IP: `pnpm test:motor` alimenta el caso gold-standard (cacheado en el `.xlsm` original) y exige reproducir **exacto** los 22 puntajes. DISC usa **dos claves distintas** (Más/Menos, estilo Cleaver) y baremos no-lineales.

## Estructura
```
lib/human/   # MOTOR (el IP): claves + baremos + scoreHuman determinista (validado)
lib/ac/      # Assessment Center (charola + SJT): rúbrica GENTZA + scoreAc (ORCSE)
lib/cv/      # Evaluador de Evidencias: extracción PDF + evaluación aislada/integrada
lib/voice/   # Role-play por voz: ElevenLabs + scoreVoice (ORCSE sobre transcript)
lib/ai.ts    # Evaluador UNO/DOS (Claude), degradación elegante sin clave
lib/store/   # persistencia: selector demo (fixtures) / archivo / Supabase por env
lib/auth/    # acceso: política pura (policy.ts) + guardias server-side (server.ts)
lib/demo/    # demo pública: decisión DEMO_MODE (mode.ts) + datos sintéticos (fixtures.json)
middleware.ts # segunda capa de acceso + refresh de la sesión
app/         # Next.js App Router (dashboard, proceso, test del candidato, reporte)
```

## Vitrina de servicios (`/vitrina`)

Presenta cada herramienta por separado, con datos sintéticos, para vender evaluaciones y capacitaciones. Flag `FF_VITRINA` (ver `docs/FLAGS.md`) y reglas de diseño en `docs/DESIGN-VITRINA.md`.

La llamada de voz en vivo de `/vitrina/role-play` gasta créditos y por eso pide dos cosas: que el despliegue no esté en `DEMO_MODE=1` y que defina `VITRINA_VOZ_KEY` (12 caracteres o más). Se abre una vez con `/vitrina/role-play?k=<clave>`; la clave queda guardada en ese navegador.
