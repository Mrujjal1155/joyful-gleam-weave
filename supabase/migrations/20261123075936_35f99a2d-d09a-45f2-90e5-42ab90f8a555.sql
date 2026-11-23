ALTER TABLE public.inhouse_products
 ADD COLUMN emoji text NOT NULL DEFAULT '',
 ADD COLUMN old_price_usd numeric,
 ADD COLUMN cost_usd numeric,
 ADD COLUMN category_id text,
 ADD COLUMN delivery_time text NOT NULL DEFAULT 'Instant delivery',
 ADD COLUMN badge text NOT NULL DEFAULT '',
 ADD COLUMN important_note text NOT NULL DEFAULT '',
 ADD COLUMN quick_guide text NOT NULL DEFAULT '',
 ADD COLUMN details jsonb NOT NULL DEFAULT '[]',
 ADD COLUMN active boolean NOT NULL DEFAULT false,
 ADD COLUMN archived boolean NOT NULL DEFAULT false,
 ADD COLUMN available_stock integer NOT NULL DEFAULT 0,
 ADD COLUMN sold_count integer NOT NULL DEFAULT 0;
REVOKE SELECT ON public.inhouse_products FROM authenticated;
GRANT SELECT (id,name,description,image_url,price_usd,order_theme,created_at,updated_at,emoji,old_price_usd,category_id,delivery_time,badge,important_note,quick_guide,details,active,archived,available_stock,sold_count) ON public.inhouse_products TO anon, authenticated;
CREATE POLICY "Public reads active inhouse products" ON public.inhouse_products FOR SELECT TO anon, authenticated USING (active AND NOT archived);
CREATE TABLE public.inhouse_stock (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL REFERENCES public.inhouse_products(id),
 content text NOT NULL,
 identity text NOT NULL,
 fingerprint text GENERATED ALWAYS AS (encode(extensions.digest(identity, 'sha256'), 'hex')) STORED UNIQUE,
 format text NOT NULL,
 status text NOT NULL DEFAULT 'available',
 order_no text,
 sold_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.inhouse_stock TO service_role;
ALTER TABLE public.inhouse_stock ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role manages inhouse stock" ON public.inhouse_stock FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX inhouse_stock_available ON public.inhouse_stock(product_id,created_at,id) WHERE status='available';
CREATE INDEX inhouse_stock_orders ON public.inhouse_stock(order_no) WHERE order_no IS NOT NULL;
CREATE TRIGGER inhouse_stock_updated_at BEFORE UPDATE ON public.inhouse_stock FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.inhouse_stock_validate() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF OLD.product_id IS DISTINCT FROM NEW.product_id OR OLD.identity IS DISTINCT FROM NEW.identity OR OLD.content IS DISTINCT FROM NEW.content THEN RAISE EXCEPTION 'Stock identity and content are immutable'; END IF;
  IF OLD.status='sold' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.order_no IS DISTINCT FROM OLD.order_no) THEN RAISE EXCEPTION 'Sold stock cannot be reused'; END IF;
 END IF;
 IF NEW.status NOT IN ('available','sold','retired') OR length(trim(NEW.identity))=0 OR length(trim(NEW.content))=0 THEN RAISE EXCEPTION 'Invalid stock item'; END IF;
 IF NEW.status='sold' AND (NEW.order_no IS NULL OR NEW.sold_at IS NULL) THEN RAISE EXCEPTION 'Sold stock must identify its order'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER inhouse_stock_validate BEFORE INSERT OR UPDATE ON public.inhouse_stock FOR EACH ROW EXECUTE FUNCTION public.inhouse_stock_validate();
CREATE OR REPLACE FUNCTION public.inhouse_stock_counts() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  UPDATE public.inhouse_products SET available_stock=available_stock + CASE WHEN NEW.status='available' THEN 1 ELSE 0 END, sold_count=sold_count + CASE WHEN NEW.status='sold' THEN 1 ELSE 0 END WHERE id=NEW.product_id;
 ELSIF TG_OP='UPDATE' THEN
  UPDATE public.inhouse_products SET available_stock=available_stock + CASE WHEN NEW.status='available' THEN 1 ELSE 0 END - CASE WHEN OLD.status='available' THEN 1 ELSE 0 END, sold_count=sold_count + CASE WHEN NEW.status='sold' THEN 1 ELSE 0 END - CASE WHEN OLD.status='sold' THEN 1 ELSE 0 END WHERE id=NEW.product_id;
 ELSE
  RAISE EXCEPTION 'Stock history cannot be deleted; retire unused stock instead';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER inhouse_stock_counts AFTER INSERT OR UPDATE OR DELETE ON public.inhouse_stock FOR EACH ROW EXECUTE FUNCTION public.inhouse_stock_counts();
CREATE OR REPLACE FUNCTION public.import_inhouse_stock(p_product_id uuid,p_items jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE item jsonb; added integer:=0; n integer;
BEGIN
 IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)>1000 OR jsonb_array_length(p_items)=0 THEN RAISE EXCEPTION 'Upload 1 to 1000 stock items at a time'; END IF;
 PERFORM id FROM public.inhouse_products WHERE id=p_product_id AND NOT archived FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Product not found'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
  IF coalesce(length(item->>'content'),0)=0 OR length(item->>'content')>20000 OR coalesce(length(item->>'identity'),0)=0 THEN RAISE EXCEPTION 'Invalid stock item'; END IF;
  INSERT INTO public.inhouse_stock(product_id,content,identity,format) VALUES(p_product_id,item->>'content',item->>'identity',item->>'format') ON CONFLICT(fingerprint) DO NOTHING;
  GET DIAGNOSTICS n=ROW_COUNT; added:=added+n;
 END LOOP;
 RETURN jsonb_build_object('added',added,'duplicates',jsonb_array_length(p_items)-added);
END $$;
REVOKE ALL ON FUNCTION public.import_inhouse_stock(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.import_inhouse_stock(uuid,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.deliver_inhouse_order(p_order_no text) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE o public.orders%ROWTYPE; pid uuid; ids uuid[]; items jsonb;
BEGIN
 SELECT * INTO o FROM public.orders WHERE order_no=p_order_no FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
 IF o.product_id NOT LIKE 'inhouse:%' THEN RAISE EXCEPTION 'Not an inhouse order'; END IF;
 IF o.status='completed' AND o.fulfil_status='completed' THEN
  RETURN jsonb_build_object('ok',true,'status','completed','items',o.delivered_content,'fresh',false);
 END IF;
 IF o.status<>'paid' OR o.paid_at IS NULL THEN RAISE EXCEPTION 'Verified payment required'; END IF;
 IF o.quantity<1 THEN RAISE EXCEPTION 'Invalid order quantity'; END IF;
 pid:=substring(o.product_id from 9)::uuid;
 PERFORM id FROM public.inhouse_products WHERE id=pid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Product not found'; END IF;
 SELECT array_agg(s.id ORDER BY s.created_at,s.id),jsonb_agg(s.content ORDER BY s.created_at,s.id) INTO ids,items
 FROM (SELECT id,content,created_at FROM public.inhouse_stock WHERE product_id=pid AND status='available' ORDER BY created_at,id LIMIT o.quantity FOR UPDATE) s;
 IF coalesce(array_length(ids,1),0)<>o.quantity THEN
  UPDATE public.orders SET fulfil_status='failed',notes=concat_ws(' | ',o.notes,'In-house stock unavailable; awaiting restock') WHERE order_no=p_order_no;
  RETURN jsonb_build_object('ok',false,'status','paid','items',NULL,'fresh',false,'error','Awaiting in-house stock');
 END IF;
 UPDATE public.inhouse_stock SET status='sold',order_no=p_order_no,sold_at=now() WHERE id=ANY(ids);
 UPDATE public.orders SET status='completed',fulfil_status='completed',fulfil_started_at=now(),delivered_content=items WHERE order_no=p_order_no;
 RETURN jsonb_build_object('ok',true,'status','completed','items',items,'fresh',true);
END $$;
REVOKE ALL ON FUNCTION public.deliver_inhouse_order(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.deliver_inhouse_order(text) TO service_role;