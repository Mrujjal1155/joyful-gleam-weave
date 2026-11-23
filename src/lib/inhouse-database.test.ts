import { before, after, test } from "node:test";
import { deepStrictEqual, strictEqual, rejects } from "node:assert";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { parseStock } from "./inhouse-stock";

const db = new PGlite();
const migrations = [
  "../../supabase/migrations/20261123074936_bb33fe71-bf4f-45e4-b093-e70ad8554149.sql",
  "../../supabase/migrations/20261123075936_35f99a2d-d09a-45f2-90e5-42ab90f8a555.sql",
  "../../supabase/migrations/20261123080348_e758bac1-b004-4dd3-8f5c-72bd3c63e4f3.sql",
  "../../supabase/migrations/20261123080622_a584bc7b-85b7-4b8e-9630-fa5a59c967b6.sql",
  "../../supabase/migrations/20261123080743_e7b5e46d-9bba-42db-bf72-126561a9a334.sql",
];

before(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; CREATE SCHEMA extensions;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
    CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    REVOKE ALL ON FUNCTION public.has_role(uuid,text) FROM PUBLIC,anon;
    GRANT EXECUTE ON FUNCTION public.has_role(uuid,text) TO authenticated,service_role;
    -- PGlite has built-in SHA-256 but no pgcrypto; provide the same digest contract for migrations.
    CREATE FUNCTION extensions.digest(text,text) RETURNS bytea LANGUAGE sql IMMUTABLE AS $$ SELECT sha256(convert_to($1,'UTF8')) $$;
    CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
    CREATE TABLE public.orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_no text UNIQUE NOT NULL, product_id text NOT NULL,
      quantity integer NOT NULL, status text NOT NULL DEFAULT 'pending', fulfil_status text NOT NULL DEFAULT 'pending',
      paid_at timestamptz, fulfil_started_at timestamptz, delivered_content jsonb, notes text
    );
    GRANT ALL ON public.orders TO service_role;
  `);
  for (const migration of migrations) await db.exec(await readFile(new URL(migration, import.meta.url), "utf8"));
});
after(async () => { await db.close(); });

async function product() {
  const id = crypto.randomUUID();
  await db.query("INSERT INTO public.inhouse_products(id,name,price_usd,cost_usd,active) VALUES($1,'Test product',10,3,true)", [id]);
  return id;
}
async function upload(id: string, text: string, format: Parameters<typeof parseStock>[1] = "lines") {
  const { rows } = await db.query<{ result: { added: number; duplicates: number } }>("SELECT public.import_inhouse_stock($1,$2::jsonb) AS result", [id, JSON.stringify(parseStock(text, format))]);
  if (!rows[0]) throw new Error("Missing import result");
  return rows[0].result;
}
async function order(id: string, quantity = 1, paid = true) {
  const orderNo = `TEST-${crypto.randomUUID()}`;
  await db.query("INSERT INTO public.orders(order_no,product_id,quantity,status,paid_at) VALUES($1,$2,$3,$4,$5)", [orderNo, `inhouse:${id}`, quantity, paid ? "paid" : "pending", paid ? new Date().toISOString() : null]);
  return orderNo;
}
async function deliver(orderNo: string) {
  const { rows } = await db.query<{ result: { ok: boolean; fresh: boolean; items: string[] | null; status: string } }>("SELECT public.deliver_inhouse_order($1) AS result", [orderNo]);
  if (!rows[0]) throw new Error("Missing delivery result");
  return rows[0].result;
}
async function counts(id: string) {
  const { rows } = await db.query<{ available_stock: number; sold_count: number }>("SELECT available_stock,sold_count FROM public.inhouse_products WHERE id=$1", [id]);
  return rows[0];
}

test("duplicate upload is rejected in the batch and on repeat upload", async () => {
  const id = await product();
  deepStrictEqual(await upload(id, "DEDUP-CODE\nDEDUP-CODE"), { added: 1, duplicates: 1 });
  deepStrictEqual(await upload(id, "DEDUP-CODE"), { added: 0, duplicates: 1 });
  deepStrictEqual(await counts(id), { available_stock: 1, sold_count: 0 });
});
test("same account cannot be uploaded to another product in a different format", async () => {
  const first = await product(); const second = await product();
  strictEqual((await upload(first, "repeat@example.com:pw", "email-password")).added, 1);
  strictEqual((await upload(second, "REPEAT@example.com | changed", "pipe")).duplicates, 1);
});
test("verified payment delivers exact quantity and repeat callbacks keep the same delivery", async () => {
  const id = await product(); await upload(id, "PAY-CODE-1\nPAY-CODE-2\nPAY-CODE-3");
  const orderNo = await order(id, 2);
  const first = await deliver(orderNo); const second = await deliver(orderNo);
  strictEqual(first.ok, true); strictEqual(first.items?.length, 2); strictEqual(first.fresh, true);
  strictEqual(second.fresh, false); deepStrictEqual(second.items, first.items);
  deepStrictEqual(await counts(id), { available_stock: 1, sold_count: 2 });
});
test("simultaneous callbacks claim one delivery only", async () => {
  const id = await product(); await upload(id, "CONCURRENT-1\nCONCURRENT-2");
  const orderNo = await order(id);
  const results = await Promise.all([deliver(orderNo), deliver(orderNo), deliver(orderNo)]);
  strictEqual(results.filter((r) => r.fresh).length, 1);
  deepStrictEqual(results[0]?.items, results[2]?.items);
  deepStrictEqual(await counts(id), { available_stock: 1, sold_count: 1 });
});
test("different orders cannot receive the same stock item", async () => {
  const id = await product(); await upload(id, "UNIQUE-1\nUNIQUE-2");
  const first = await order(id); const second = await order(id);
  const results = await Promise.all([deliver(first), deliver(second)]);
  strictEqual(results.every((r) => r.ok), true);
  strictEqual(new Set(results.flatMap((r) => r.items ?? [])).size, 2);
  deepStrictEqual(await counts(id), { available_stock: 0, sold_count: 2 });
});
test("unpaid orders never consume stock", async () => {
  const id = await product(); await upload(id, "UNPAID-1");
  await rejects(() => deliverOrderUnpaid(id), /Verified payment required/);
  deepStrictEqual(await counts(id), { available_stock: 1, sold_count: 0 });
});
async function deliverOrderUnpaid(id: string) { return deliver(await order(id, 1, false)); }
test("insufficient stock never partially delivers; restock allows the paid order to retry", async () => {
  const id = await product(); await upload(id, "SHORT-1");
  const orderNo = await order(id, 2); const result = await deliver(orderNo);
  strictEqual(result.ok, false); strictEqual(result.status, "paid"); strictEqual(result.items, null);
  deepStrictEqual(await counts(id), { available_stock: 1, sold_count: 0 });
  await upload(id, "SHORT-2"); strictEqual((await deliver(orderNo)).items?.length, 2);
});
test("sold stock cannot be re-uploaded or reset for resale", async () => {
  const id = await product(); await upload(id, "SOLD-1"); await deliver(await order(id));
  strictEqual((await upload(id, "SOLD-1")).duplicates, 1);
  await rejects(() => db.query("UPDATE public.inhouse_stock SET status='available' WHERE product_id=$1", [id]), /Sold stock cannot be reused/);
});
test("public visitors cannot read account contents or unit costs or call delivery", async () => {
  await db.exec("SET ROLE anon");
  try {
    await db.query("SELECT id,name,available_stock FROM public.inhouse_products");
    await rejects(() => db.query("SELECT cost_usd FROM public.inhouse_products"), /permission denied/);
    await rejects(() => db.query("SELECT content FROM public.inhouse_stock"), /permission denied/);
    await rejects(() => db.query("SELECT public.deliver_inhouse_order('TEST')"), /permission denied/);
  } finally { await db.exec("RESET ROLE"); }
});
test("retired stock remains excluded and cannot be uploaded again", async () => {
  const id = await product(); await upload(id, "RETIRED-1");
  const { rows } = await db.query<{ retired: boolean }>("SELECT public.retire_inhouse_stock(id) AS retired FROM public.inhouse_stock WHERE product_id=$1", [id]);
  strictEqual(rows[0]?.retired, true);
  deepStrictEqual(await counts(id), { available_stock: 0, sold_count: 0 });
  strictEqual((await upload(id, "RETIRED-1")).duplicates, 1);
});
test("public catalogue hides inactive and archived products", async () => {
  const id = await product();
  await db.query("UPDATE public.inhouse_products SET active=false WHERE id=$1", [id]);
  await db.exec("SET ROLE anon");
  try { strictEqual((await db.query("SELECT id FROM public.inhouse_products WHERE id=$1", [id])).rows.length, 0); }
  finally { await db.exec("RESET ROLE"); }
  await db.query("UPDATE public.inhouse_products SET active=true,archived=true WHERE id=$1", [id]);
  await db.exec("SET ROLE anon");
  try { strictEqual((await db.query("SELECT id FROM public.inhouse_products WHERE id=$1", [id])).rows.length, 0); }
  finally { await db.exec("RESET ROLE"); }
});