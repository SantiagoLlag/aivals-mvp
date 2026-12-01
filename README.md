# Aivals — MVP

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
lib/store/   # persistencia: selector archivo <-> Supabase por env
lib/auth/    # acceso: política pura (policy.ts) + guardias server-side (server.ts)
middleware.ts # segunda capa de acceso + refresh de la sesión
app/         # Next.js App Router (dashboard, proceso, test del candidato, reporte)
```
