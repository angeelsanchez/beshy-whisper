-- Preferencia "privado por defecto" usada por /api/user/settings y WhisperForm.
-- La columna existía en PROD pero nunca tuvo migración; STG la perdió al clonar el esquema.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS default_post_privacy TEXT NOT NULL DEFAULT 'public'
  CHECK (default_post_privacy IN ('public', 'private'));
