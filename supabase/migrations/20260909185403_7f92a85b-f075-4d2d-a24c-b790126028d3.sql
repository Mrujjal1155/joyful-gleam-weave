CREATE TABLE IF NOT EXISTS public.binance_credentials (
  id integer PRIMARY KEY DEFAULT 1,
  api_key text NOT NULL,
  api_secret text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT binance_credentials_single_row CHECK (id = 1)
);

GRANT ALL ON public.binance_credentials TO service_role;

ALTER TABLE public.binance_credentials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role manages binance credentials"
ON public.binance_credentials FOR ALL
TO service_role
USING (true) WITH CHECK (true);

CREATE TRIGGER update_binance_credentials_updated_at
BEFORE UPDATE ON public.binance_credentials
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();