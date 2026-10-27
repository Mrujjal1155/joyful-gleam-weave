import { describe, expect, it } from "vitest";
import { buildSlugMap, slugify } from "./product-slug";

describe("product slugs", () => {
  it("makes descriptive slugs", () => {
    expect(slugify("Lovable PRO 10K Credits")).toBe("lovable-pro-10k-credits");
  });
  it("keeps duplicate names unique", () => {
    const m = buildSlugMap([
      { id: "b", name: "ChatGPT Plus" },
      { id: "a", name: "ChatGPT Plus" },
    ]);
    expect(m.get("a")).toBe("chatgpt-plus");
    expect(m.get("b")).toBe("chatgpt-plus-2");
  });
});
