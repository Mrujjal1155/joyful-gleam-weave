-- Shop tables
CREATE TABLE IF NOT EXISTS public.bot_settings (
  key text PRIMARY KEY,
  value text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.bot_settings TO anon;
GRANT SELECT ON public.bot_settings TO authenticated;
GRANT ALL ON public.bot_settings TO service_role;
ALTER TABLE public.bot_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bot_settings public read" ON public.bot_settings FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.currency_rates (
  code text PRIMARY KEY,
  rate numeric NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  locale_tag text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.currency_rates TO anon;
GRANT SELECT ON public.currency_rates TO authenticated;
GRANT ALL ON public.currency_rates TO service_role;
ALTER TABLE public.currency_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "currency_rates public read" ON public.currency_rates FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.product_overrides (
  product_id text PRIMARY KEY,
  name text,
  description text,
  image_url text,
  badge text,
  price_usd numeric,
  featured boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  sort_order integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.product_overrides TO anon;
GRANT SELECT ON public.product_overrides TO authenticated;
GRANT ALL ON public.product_overrides TO service_role;
ALTER TABLE public.product_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY "product_overrides public read" ON public.product_overrides FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no text NOT NULL UNIQUE,
  product_id text NOT NULL,
  product_name text NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL,
  total numeric NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  customer_name text,
  customer_email text,
  payment_method text,
  txid text,
  qorix_order_id text,
  delivered_content jsonb,
  notes text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.orders TO service_role;
GRANT SELECT ON public.orders TO authenticated;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "orders admin read" ON public.orders FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.binance_credentials (
  id bigserial PRIMARY KEY,
  api_key text NOT NULL,
  api_secret text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.binance_credentials TO service_role;
ALTER TABLE public.binance_credentials ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER update_bot_settings_updated_at BEFORE UPDATE ON public.bot_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_currency_rates_updated_at BEFORE UPDATE ON public.currency_rates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_product_overrides_updated_at BEFORE UPDATE ON public.product_overrides FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_binance_credentials_updated_at BEFORE UPDATE ON public.binance_credentials FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.currency_rates (code, rate, is_active, locale_tag) VALUES
  ('BDT', 120, true, 'bn-BD'),
  ('USD', 1, true, 'en-US')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.bot_settings (key, value) VALUES
  ('margin_percent', '50'),
  ('default_currency', 'BDT')
ON CONFLICT (key) DO NOTHING;