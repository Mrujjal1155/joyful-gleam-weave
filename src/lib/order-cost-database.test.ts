import { test } from "node:test";
import { strictEqual } from "node:assert";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("new in-house orders snapshot unit cost and keep it after product edits", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE public.orders(order_no text,product_id text);
      CREATE TABLE public.inhouse_products(id uuid,cost_usd numeric);
      INSERT INTO public.inhouse_products VALUES('11111111-1111-4111-8111-111111111111',700);`);
    await db.exec(await readFile(new URL("../../supabase/migrations/20261123083022_ef5c86b8-6f07-4940-ab79-d25baf4b53b2.sql", import.meta.url), "utf8"));
    await db.exec(`INSERT INTO public.orders(order_no,product_id) VALUES('OWN','inhouse:11111111-1111-4111-8111-111111111111');
      UPDATE public.inhouse_products SET cost_usd=900;
      INSERT INTO public.orders(order_no,product_id,unit_cost_usd) VALUES('SUPPLIER','supplier-id',120);`);
    const { rows } = await db.query<{ order_no: string; unit_cost_usd: string; recorded: boolean }>("SELECT order_no,unit_cost_usd,cost_recorded_at IS NOT NULL AS recorded FROM public.orders ORDER BY order_no");
    strictEqual(Number(rows[0]?.unit_cost_usd), 700);
    strictEqual(rows[0]?.recorded, true);
    strictEqual(Number(rows[1]?.unit_cost_usd), 120);
    strictEqual(rows[1]?.recorded, true);
  } finally { await db.close(); }
});