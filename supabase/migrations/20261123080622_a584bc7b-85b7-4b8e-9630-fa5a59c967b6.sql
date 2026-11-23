REVOKE ALL ON public.inhouse_products FROM anon,authenticated;
GRANT SELECT (id,name,description,image_url,price_usd,order_theme,created_at,updated_at,emoji,old_price_usd,category_id,delivery_time,badge,important_note,quick_guide,details,active,archived,available_stock,sold_count) ON public.inhouse_products TO anon,authenticated;
REVOKE ALL ON public.inhouse_stock FROM anon,authenticated;
GRANT ALL ON public.inhouse_products,public.inhouse_stock TO service_role;