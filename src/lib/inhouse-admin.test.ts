import { test } from "node:test";
import { rejects, strictEqual } from "node:assert";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireInhouseAdmin } from "./inhouse-admin.server";

test("non-admin users cannot manage in-house products", async () => {
  const supabase = { rpc: async (name: string, args: { _role: string; _user_id: string }) => {
    strictEqual(name, "has_role");
    strictEqual(args._role, "admin");
    strictEqual(args._user_id, "ordinary-user");
    return { data: false, error: null };
  } } as unknown as SupabaseClient<Database>;
  await rejects(() => requireInhouseAdmin({ supabase, userId: "ordinary-user", claims: {} }), /Forbidden/);
});

test("role lookup errors fail closed", async () => {
  const supabase = { rpc: async () => ({ data: true, error: { message: "lookup failed" } }) } as unknown as SupabaseClient<Database>;
  await rejects(() => requireInhouseAdmin({ supabase, userId: "ordinary-user", claims: {} }), /Forbidden/);
});