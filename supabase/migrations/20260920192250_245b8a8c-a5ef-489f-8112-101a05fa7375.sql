DROP POLICY IF EXISTS "Public can read site settings" ON public.bot_settings;
CREATE POLICY "Public can read site settings" ON public.bot_settings
FOR SELECT TO anon, authenticated
USING (key <> ALL (ARRAY['eps_username','eps_password','eps_hash_key','eps_secret_key','eps_merchant_id','eps_store_id','resend_api_key','binance_api_key','binance_api_secret','binance_pay_key','binance_pay_secret','qorix_api_key']::text[]));