-- Borrado de cuenta (DELETE /api/user/account, src/lib/account-deletion.ts).
-- El borrado de datos se hace explícitamente en código, en orden de
-- dependencias, para no depender de las reglas ON DELETE de las tablas legacy
-- (users, entries, likes, objectives, follows, push_tokens), cuyo CREATE TABLE
-- no está en migraciones. Esta migración solo corrige las dos FKs trackeadas
-- que impedirían borrar una cuenta y el cálculo de posición de fundador.
-- Idempotente: se puede ejecutar varias veces.

-- 1. affiliate_commissions es contabilidad que hay que conservar (obligación
--    legal de facturación). Su referral_id era NOT NULL y sin ON DELETE, así
--    que borrar el referral de un usuario referido por un afiliado fallaba.
--    Se anonimiza: la comisión se queda y pierde el vínculo con el usuario.
ALTER TABLE public.affiliate_commissions
  ALTER COLUMN referral_id DROP NOT NULL;

ALTER TABLE public.affiliate_commissions
  DROP CONSTRAINT IF EXISTS affiliate_commissions_referral_id_fkey;

ALTER TABLE public.affiliate_commissions
  ADD CONSTRAINT affiliate_commissions_referral_id_fkey
  FOREIGN KEY (referral_id) REFERENCES public.referrals(id) ON DELETE SET NULL;

-- 2. referrals.code apuntaba a referral_codes sin ON DELETE: borrar el código
--    de un usuario (cascade desde users) fallaba si alguien se había registrado
--    con él. El código de usuario desaparece con su dueño; sus referidos ya
--    estaban activados, así que no hay re-atribución posible.
ALTER TABLE public.referrals
  DROP CONSTRAINT IF EXISTS referrals_code_fkey;

ALTER TABLE public.referrals
  ADD CONSTRAINT referrals_code_fkey
  FOREIGN KEY (code) REFERENCES public.referral_codes(code) ON DELETE CASCADE;

-- 3. Borrar una cuenta fundadora libera su plaza (el cupo se cuenta con
--    count(*)). La posición siguiente era count + 1, que tras liberar una plaza
--    intermedia colisiona con la UNIQUE de founders.position. Ahora es max + 1.
CREATE OR REPLACE FUNCTION public.grant_founder_if_available(p_user_id UUID)
RETURNS TABLE(granted BOOLEAN, "position" INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cap INTEGER;
  v_enabled BOOLEAN;
  v_count INTEGER;
  v_next_position INTEGER;
BEGIN
  IF EXISTS (SELECT 1 FROM public.founders WHERE user_id = p_user_id) THEN
    RETURN QUERY SELECT false, f.position FROM public.founders f WHERE f.user_id = p_user_id;
    RETURN;
  END IF;

  SELECT (value #>> '{}')::boolean INTO v_enabled
  FROM public.app_config WHERE key = 'founders_enabled' FOR UPDATE;

  IF v_enabled IS NOT TRUE THEN
    RETURN QUERY SELECT false, NULL::INTEGER;
    RETURN;
  END IF;

  SELECT (value #>> '{}')::integer INTO v_cap
  FROM public.app_config WHERE key = 'founders_cap' FOR UPDATE;

  SELECT count(*) INTO v_count FROM public.founders;

  IF v_count >= v_cap THEN
    RETURN QUERY SELECT false, NULL::INTEGER;
    RETURN;
  END IF;

  SELECT COALESCE(max(f.position), 0) + 1 INTO v_next_position FROM public.founders f;

  INSERT INTO public.founders (user_id, position) VALUES (p_user_id, v_next_position);

  RETURN QUERY SELECT true, v_next_position;
END;
$$;
