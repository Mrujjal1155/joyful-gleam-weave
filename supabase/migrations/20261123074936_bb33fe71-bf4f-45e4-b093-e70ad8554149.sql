CREATE TABLE public.inhouse_products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL,
 description text NOT NULL DEFAULT '',
 image_url text,
 price_usd numeric NOT NULL,
 order_theme text NOT NULL DEFAULT 'default',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.inhouse_products TO authenticated;
GRANT ALL ON public.inhouse_products TO service_role;
ALTER TABLE public.inhouse_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read inhouse drafts" ON public.inhouse_products FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Service role manages inhouse drafts" ON public.inhouse_products FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE TRIGGER inhouse_products_updated_at BEFORE UPDATE ON public.inhouse_products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();