ALTER TABLE public.eps_forwarding_transactions
  ADD COLUMN IF NOT EXISTS central_payment_id text,
  ADD COLUMN IF NOT EXISTS ipn_status text NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS webhook_status text NOT NULL DEFAULT 'NONE';

UPDATE public.eps_forwarding_transactions
  SET central_payment_id = merchant_transaction_id
  WHERE central_payment_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS eps_fwd_tx_central_payment_id_key
  ON public.eps_forwarding_transactions (central_payment_id);
CREATE INDEX IF NOT EXISTS eps_fwd_tx_mtx_idx
  ON public.eps_forwarding_transactions (merchant_transaction_id);
CREATE INDEX IF NOT EXISTS eps_fwd_tx_eps_tx_idx
  ON public.eps_forwarding_transactions (eps_transaction_id);
CREATE INDEX IF NOT EXISTS eps_fwd_tx_order_idx
  ON public.eps_forwarding_transactions (order_id);
CREATE INDEX IF NOT EXISTS eps_fwd_tx_website_code_idx
  ON public.eps_forwarding_transactions (website_code);

INSERT INTO public.bot_settings (key, value)
VALUES ('fwd_amount_tolerance', '0')
ON CONFLICT (key) DO NOTHING;