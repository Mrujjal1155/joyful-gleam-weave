ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS unit_cost_usd numeric, ADD COLUMN IF NOT EXISTS cost_recorded_at timestamptz;
CREATE OR REPLACE FUNCTION public.orders_capture_cost() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.product_id LIKE 'inhouse:%' THEN
  SELECT cost_usd INTO NEW.unit_cost_usd FROM public.inhouse_products WHERE id=substring(NEW.product_id from 9)::uuid;
 END IF;
 IF NEW.unit_cost_usd IS NOT NULL THEN
  IF NEW.unit_cost_usd < 0 THEN RAISE EXCEPTION 'Purchase cost cannot be negative'; END IF;
  NEW.cost_recorded_at := now();
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER orders_capture_cost BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.orders_capture_cost();