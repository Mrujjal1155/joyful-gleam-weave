ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS external_ref text,
  ADD COLUMN IF NOT EXISTS fulfil_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS fulfil_started_at timestamptz;

UPDATE public.orders SET external_ref = 'shop-' || order_no WHERE external_ref IS NULL;
UPDATE public.orders SET fulfil_status = 'completed' WHERE status = 'completed' OR delivered_content IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS orders_external_ref_key ON public.orders(external_ref);

CREATE OR REPLACE FUNCTION public.orders_set_external_ref()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.external_ref IS NULL OR NEW.external_ref = '' THEN
    NEW.external_ref := 'shop-' || NEW.order_no;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS orders_set_external_ref_trigger ON public.orders;
CREATE TRIGGER orders_set_external_ref_trigger BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.orders_set_external_ref();