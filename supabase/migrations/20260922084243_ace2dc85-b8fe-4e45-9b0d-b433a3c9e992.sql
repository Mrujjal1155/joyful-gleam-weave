DROP POLICY IF EXISTS "Public can read branding site assets" ON storage.objects;

CREATE POLICY "Public can read branding site assets"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (bucket_id = 'site-assets' AND position('/' in name) = 0);