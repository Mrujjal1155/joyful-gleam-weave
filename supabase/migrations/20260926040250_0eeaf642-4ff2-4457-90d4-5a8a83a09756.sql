DROP POLICY IF EXISTS "Public can read site settings" ON public.bot_settings;
CREATE POLICY "Public can read site settings" ON public.bot_settings
FOR SELECT TO anon, authenticated
USING (
  key !~* '(key|secret|pass|token|hash|merchant_id|store_id|username)'
);