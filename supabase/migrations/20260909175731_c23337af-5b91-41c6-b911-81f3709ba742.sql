-- Roles
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- Site / email / payment settings
CREATE TABLE IF NOT EXISTS public.bot_settings (
  key text PRIMARY KEY,
  value text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.bot_settings TO anon, authenticated;
GRANT ALL ON public.bot_settings TO service_role;
ALTER TABLE public.bot_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read site settings" ON public.bot_settings FOR SELECT TO anon, authenticated USING (true);
CREATE TRIGGER update_bot_settings_updated_at BEFORE UPDATE ON public.bot_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Per-product overrides on top of the reseller API catalogue
CREATE TABLE IF NOT EXISTS public.product_overrides (
  product_id text PRIMARY KEY,
  name text,
  description text,
  image_url text,
  price_usd numeric,
  badge text,
  hidden boolean NOT NULL DEFAULT false,
  featured boolean NOT NULL DEFAULT false,
  sort_order integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.product_overrides TO anon, authenticated;
GRANT ALL ON public.product_overrides TO service_role;
ALTER TABLE public.product_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read product overrides" ON public.product_overrides FOR SELECT TO anon, authenticated USING (true);
CREATE TRIGGER update_product_overrides_updated_at BEFORE UPDATE ON public.product_overrides
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Currency conversion table (BDT default)
CREATE TABLE IF NOT EXISTS public.currency_rates (
  code text PRIMARY KEY,
  rate numeric NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  locale_tag text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.currency_rates TO anon, authenticated;
GRANT ALL ON public.currency_rates TO service_role;
ALTER TABLE public.currency_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read currency rates" ON public.currency_rates FOR SELECT TO anon, authenticated USING (true);
CREATE TRIGGER update_currency_rates_updated_at BEFORE UPDATE ON public.currency_rates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.currency_rates (code, rate, is_active, locale_tag) VALUES
  ('USD', 1, true, 'en-US'),
  ('BDT', 122, true, 'bn-BD'),
  ('INR', 88, true, 'en-IN'),
  ('EUR', 0.92, true, 'de-DE'),
  ('PKR', 278, false, 'en-PK')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.bot_settings (key, value) VALUES
  ('pricing_margin_percent', '50'),
  ('site_default_currency', 'BDT')
ON CONFLICT (key) DO NOTHING;