import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { buildSlugMap, slugify } from "./product-slug";

describe("product slugs", () => {
  test("makes descriptive slugs", () => {
    strictEqual(slugify("Lovable PRO 10K Credits"), "lovable-pro-10k-credits");
  });
  test("keeps duplicate names unique", () => {
    const m = buildSlugMap([
      { id: "b", name: "ChatGPT Plus" },
      { id: "a", name: "ChatGPT Plus" },
    ]);
    strictEqual(m.get("a"), "chatgpt-plus");
    strictEqual(m.get("b"), "chatgpt-plus-2");
  });
});
