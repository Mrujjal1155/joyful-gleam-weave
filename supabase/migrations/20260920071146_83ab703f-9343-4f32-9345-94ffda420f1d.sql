-- EPS Payment Forwarding module (isolated)

CREATE TABLE public.eps_forwarding_websites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  domain text NOT NULL,
  website_code text NOT NULL UNIQUE,
  api_key text NOT NULL UNIQUE,
  api_secret text NOT NULL,
  webhook_url text NOT NULL,
  webhook_secret text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.eps_forwarding_websites TO service_role;
ALTER TABLE public.eps_forwarding_websites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role manages forwarding websites" ON public.eps_forwarding_websites FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE TRIGGER update_eps_forwarding_websites_updated_at BEFORE UPDATE ON public.eps_forwarding_websites FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.eps_forwarding_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id uuid NOT NULL REFERENCES public.eps_forwarding_websites(id) ON DELETE CASCADE,
  website_code text NOT NULL,
  order_id text NOT NULL,
  merchant_transaction_id text NOT NULL UNIQUE,
  eps_transaction_id text,
  amount numeric NOT NULL,
  currency text NOT NULL DEFAULT 'BDT',
  verified_amount numeric,
  status text NOT NULL DEFAULT 'PENDING',
  customer_name text,
  customer_email text,
  customer_phone text,
  product_name text,
  redirect_url text,
  error text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (website_id, order_id)
);
GRANT ALL ON public.eps_forwarding_transactions TO service_role;
ALTER TABLE public.eps_forwarding_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role manages forwarding transactions" ON public.eps_forwarding_transactions FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE TRIGGER update_eps_forwarding_transactions_updated_at BEFORE UPDATE ON public.eps_forwarding_transactions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_eps_fwd_tx_website ON public.eps_forwarding_transactions (website_id, created_at DESC);
CREATE INDEX idx_eps_fwd_tx_status ON public.eps_forwarding_transactions (status);
CREATE INDEX idx_eps_fwd_tx_eps_id ON public.eps_forwarding_transactions (eps_transaction_id);

CREATE TABLE public.eps_ipn_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id uuid REFERENCES public.eps_forwarding_transactions(id) ON DELETE SET NULL,
  website_id uuid REFERENCES public.eps_forwarding_websites(id) ON DELETE SET NULL,
  merchant_transaction_id text,
  eps_transaction_id text,
  amount numeric,
  gateway_status text,
  processing_status text NOT NULL DEFAULT 'received',
  raw_payload text,
  decrypted jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.eps_ipn_logs TO service_role;
ALTER TABLE public.eps_ipn_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role manages ipn logs" ON public.eps_ipn_logs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX idx_eps_ipn_logs_created ON public.eps_ipn_logs (created_at DESC);
CREATE INDEX idx_eps_ipn_logs_mtx ON public.eps_ipn_logs (merchant_transaction_id);

CREATE TABLE public.eps_webhook_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id uuid NOT NULL REFERENCES public.eps_forwarding_websites(id) ON DELETE CASCADE,
  transaction_id uuid REFERENCES public.eps_forwarding_transactions(id) ON DELETE SET NULL,
  event text NOT NULL,
  event_id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id text,
  url text NOT NULL,
  payload jsonb,
  attempt integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  http_status integer,
  response text,
  status text NOT NULL DEFAULT 'pending',
  next_retry_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.eps_webhook_logs TO service_role;
ALTER TABLE public.eps_webhook_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role manages webhook logs" ON public.eps_webhook_logs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE TRIGGER update_eps_webhook_logs_updated_at BEFORE UPDATE ON public.eps_webhook_logs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_eps_webhook_logs_created ON public.eps_webhook_logs (created_at DESC);
CREATE INDEX idx_eps_webhook_logs_retry ON public.eps_webhook_logs (status, next_retry_at);
CREATE UNIQUE INDEX idx_eps_webhook_logs_tx_event ON public.eps_webhook_logs (transaction_id, event) WHERE transaction_id IS NOT NULL;

CREATE TABLE public.eps_forwarding_api_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  website_id uuid REFERENCES public.eps_forwarding_websites(id) ON DELETE SET NULL,
  website_code text,
  endpoint text NOT NULL,
  ip text,
  status_code integer NOT NULL,
  order_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.eps_forwarding_api_logs TO service_role;
ALTER TABLE public.eps_forwarding_api_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role manages forwarding api logs" ON public.eps_forwarding_api_logs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX idx_eps_fwd_api_logs_rate ON public.eps_forwarding_api_logs (website_id, created_at DESC);

-- Security fix: stop exposing secret settings values through the public Data API.
DROP POLICY IF EXISTS "Public can read site settings" ON public.bot_settings;
CREATE POLICY "Public can read site settings" ON public.bot_settings
FOR SELECT TO anon, authenticated
USING (
  key NOT IN (
    'eps_username','eps_password','eps_hash_key','eps_secret_key','eps_merchant_id','eps_store_id',
    'resend_api_key','binance_api_key','binance_api_secret','binance_pay_key','binance_pay_secret'
  )
);