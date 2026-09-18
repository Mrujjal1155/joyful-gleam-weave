CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  discount_type text NOT NULL DEFAULT 'percent',
  discount_value numeric NOT NULL DEFAULT 0,
  min_total numeric NOT NULL DEFAULT 0,
  max_uses integer,
  used_count integer NOT NULL DEFAULT 0,
  product_id text,
  note text,
  active boolean NOT NULL DEFAULT true,
  expires_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT ALL ON public.coupons TO service_role;

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role manages coupons"
  ON public.coupons FOR ALL
  TO service_role
  USING (true) WITH CHECK (true);

CREATE TRIGGER update_coupons_updated_at
  BEFORE UPDATE ON public.coupons
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.coupons_validate()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.code := upper(trim(NEW.code));
  IF NEW.code = '' THEN
    RAISE EXCEPTION 'Coupon code cannot be empty';
  END IF;
  IF NEW.discount_type NOT IN ('percent', 'fixed') THEN
    RAISE EXCEPTION 'Coupon type must be percent or fixed';
  END IF;
  IF NEW.discount_value <= 0 THEN
    RAISE EXCEPTION 'Coupon value must be greater than zero';
  END IF;
  IF NEW.discount_type = 'percent' AND NEW.discount_value > 100 THEN
    RAISE EXCEPTION 'Percent coupon cannot exceed 100';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER coupons_validate_trigger
  BEFORE INSERT OR UPDATE ON public.coupons
  FOR EACH ROW EXECUTE FUNCTION public.coupons_validate();

ALTER TABLE public.orders ADD COLUMN coupon_code text;
ALTER TABLE public.orders ADD COLUMN discount numeric NOT NULL DEFAULT 0;