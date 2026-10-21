-- Privacidad por defecto: las visitas al pueblo empiezan desactivadas para filas nuevas.
-- Las filas existentes no se tocan (cada usuario ya eligió o tenía el valor anterior).
DO $$
BEGIN
  IF to_regclass('public.town_settings') IS NOT NULL THEN
    ALTER TABLE public.town_settings ALTER COLUMN visits_enabled SET DEFAULT false;
  END IF;
END $$;
