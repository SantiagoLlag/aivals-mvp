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
| `VOICE_START_LIMIT` | Intentos de llamada de voz por candidato (1–10, def. `3`). Ver **Límites de gasto** | — |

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

## Límites de gasto (IA y voz)
Las rutas del candidato son públicas por token, y un token puede circular (el de la demo del `/tour` está en este
repo). Por eso el gasto se limita **por candidato** y queda guardado en su registro (`candidates.spend`, jsonb), no en
memoria: sobrevive a los cold starts y vale igual en todas las instancias de Vercel.

| Ruta | Gasta | Límite | Al excederlo |
|---|---|---|---|
| `POST /api/test/<token>/cv` | IA (evaluación del CV) | 1 por candidato; PDF ≤ 4 MB, verificado por contenido (`%PDF-`), ≤ 20 páginas | `409`; `413` / `400` |
| `POST /api/test/<token>/ac` | IA (calificación ORCSE) | 1 por candidato; body ≤ 256 KB, ≤ 20 respuestas por sección, ≤ 3 000 caracteres c/u, solo ids del ejercicio | `409`; `413` / `400` |
| `POST /api/test/<token>/voice/start` | ElevenLabs (URL firmada = una llamada) | `VOICE_START_LIMIT` por candidato (def. 3) | `429` |
| `POST /api/test/<token>/voice` | ElevenLabs (transcript) + IA | 1 por candidato; body ≤ 2 KB, `conversationId` `[A-Za-z0-9_-]{1,128}` | `409`; `413` / `400` |
| Rutas del psicólogo que gastan (nuevo proceso, perfil, AC, voz, interpretación, CV integrado, LinkedIn) | IA / fetch externo | Sesión obligatoria + topes de entrada: puesto ≤ 15 000 caracteres, empresa ≤ 5 000, nombre ≤ 200, body ≤ 128 KB (8 KB al generar el AC, 4 KB al importar), link ≤ 2 048 | `400` / `413` |

Cómo se aplica:
- Cada ruta del candidato reserva su unidad con `claimSpend()` (`lib/spend/server.ts`) **después** de validar la
  entrada y **antes** de llamar al proveedor: un PDF ilegible o un body inválido no consume el intento. La reserva es
  atómica: en Supabase es un compare-and-swap sobre `spend.v`; en el store de archivo, un candado en proceso. Si el
  proveedor falla antes de entregar algo (sin URL firmada, sin transcript, sin captura guardada) la unidad se devuelve.
  Si el store no puede contar (p. ej. falta la columna), responde `503`: falla cerrado.
- Los bodies se leen con tope en streaming (`readJsonCapped` / `readFormCapped`); no se confía en `Content-Length`.
- **Reabrir** (panel → candidato → Reabrir) pone en cero el contador de la actividad: CV, AC, o Voz (llamada y
  calificación). Un candidato que agotó los intentos de llamada sin terminar aparece con "Voz" disponible en Reabrir.
- `pnpm test:spend` prueba los topes y presupuestos llamando a los handlers reales con el LLM y ElevenLabs simulados, y
  falla si una función o ruta nueva que gasta no pasa por ellos.
- Las rutas del psicólogo no tienen presupuesto por usuario: ya exigen sesión de una lista cerrada de correos de un solo
  despacho; el techo para un error o una cuenta comprometida es el límite de gasto del proveedor (abajo).

No hay rate limit por IP en el código: un contador en memoria no sirve en serverless (cada instancia tiene el suyo) y
un limitador durable pediría otro servicio. El límite por IP va en el borde, con el Firewall de Vercel (paso 3).

Pasos del dueño (una vez, antes de desplegar este cambio):
1. **Supabase → SQL Editor**: corre `docs/migrations/2026-12-candidates-spend.sql` (agrega la columna `spend`; es
   aditiva e idempotente). Sin ella, CV/AC/voz responden `503` y Reabrir falla.
2. **Vercel**: opcional, `VOICE_START_LIMIT` si quieres otro número de intentos de llamada (1–10).
3. **Vercel → proyecto → Firewall → Add rule**: *If* `Request Path` *starts with* `/api/test/` *and* `Method` *equals*
   `POST` → *Rate limit*, ventana fija de 60 s, 20 peticiones, por IP, acción *Deny* (429). Un candidato real hace de seis a
   ocho en toda su evaluación. Verifica que tu plan incluya reglas de rate limit.
4. **Anthropic Console**: usa una clave de un workspace dedicado a esta app y fija su **límite de gasto mensual**
   (Settings → Limits). Es el techo duro si todo lo demás falla.
5. **ElevenLabs → agente del role-play**: confirma que tenga **autenticación activada** (solo URLs firmadas; si es
   público, cualquiera con el `agent_id`, que viaja en la URL firmada, puede llamarlo sin pasar por esta app); fija la
   **duración máxima de la conversación**, el **límite de llamadas concurrentes** y el **límite diario** del agente; y en
   la suscripción desactiva o acota el cobro por excedente.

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
pnpm test:spend              # topes de entrada + presupuesto por candidato (LLM y ElevenLabs simulados)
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
lib/spend/   # límites de gasto: topes y presupuesto puros (policy.ts) + lectura con tope y reserva (server.ts)
middleware.ts # segunda capa de acceso + refresh de la sesión
app/         # Next.js App Router (dashboard, proceso, test del candidato, reporte)
```
