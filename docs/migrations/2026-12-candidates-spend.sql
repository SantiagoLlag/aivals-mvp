-- Presupuesto de gasto (IA/voz) por candidato. Ver README → "Límites de gasto".
-- Aditiva e idempotente: se puede correr más de una vez. Correr en Supabase → SQL Editor
-- ANTES de desplegar el código que la usa (sin la columna, las rutas que gastan responden 503).
alter table public.candidates add column if not exists spend jsonb;

-- Forma: {"v": 3, "cv": 1, "ac": 1, "voiceScore": 1, "voiceStart": 2}
--   v           versión; sube en cada cambio (compare-and-swap desde lib/store/supabase.ts)
--   cv, ac      evaluaciones de IA consumidas (máx. 1 cada una)
--   voiceScore  transcript + calificación de la llamada (máx. 1)
--   voiceStart  URLs firmadas de ElevenLabs emitidas (máx. VOICE_START_LIMIT, default 3)
-- "Reabrir" en el panel pone en cero los contadores de la vertical reabierta.
comment on column public.candidates.spend is
  'Presupuesto de gasto IA/voz del candidato (lib/spend/policy.ts). Solo lo escribe el servidor.';
