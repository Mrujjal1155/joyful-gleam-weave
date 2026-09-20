INSERT INTO public.bot_settings (key, value) VALUES
  ('site_nav', 'Home|/\nProducts|/store\nAbout Us|/about\nBlog|/blog\nFAQ|/faq'),
  ('site_footer_quick', 'Home|/\nProducts|/store\nAbout Us|/about\nBlog|/blog\nFAQ|/faq\nTrack Order|/track'),
  ('site_footer_support', 'Products|/store\nFAQ|/faq\nRefund Policy|/store\nTerms of Service|/store\nPrivacy Policy|/store')
ON CONFLICT (key) DO UPDATE SET
  value = EXCLUDED.value,
  updated_at = now();