DROP POLICY "Admins read inhouse drafts" ON public.inhouse_products;
DROP POLICY "Public reads active inhouse products" ON public.inhouse_products;
CREATE POLICY "Public or admin reads inhouse products" ON public.inhouse_products FOR SELECT TO anon,authenticated USING ((active AND NOT archived) OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(),'admin')));
CREATE OR REPLACE FUNCTION public.retire_inhouse_stock(p_id uuid) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE pid uuid; n integer;
BEGIN
 SELECT product_id INTO pid FROM public.inhouse_stock WHERE id=p_id;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM id FROM public.inhouse_products WHERE id=pid FOR UPDATE;
 UPDATE public.inhouse_stock SET status='retired' WHERE id=p_id AND status='available';
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n=1;
END $$;
REVOKE ALL ON FUNCTION public.retire_inhouse_stock(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retire_inhouse_stock(uuid) TO service_role;