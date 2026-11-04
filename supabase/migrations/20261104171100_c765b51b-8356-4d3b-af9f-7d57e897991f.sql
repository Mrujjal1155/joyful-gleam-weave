CREATE TABLE public.banned_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  value text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, value)
);
GRANT ALL ON public.banned_customers TO service_role;
ALTER TABLE public.banned_customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role manages bans" ON public.banned_customers FOR ALL TO service_role USING (true) WITH CHECK (true);