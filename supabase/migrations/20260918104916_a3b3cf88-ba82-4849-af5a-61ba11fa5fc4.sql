ALTER TABLE public.support_messages ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS order_id text;