import { test } from "node:test";
import { strictEqual } from "node:assert";
import { quickcashBannerUrl, resolveQuickCashBanner } from "./quickcash-image";

test("admin uploaded image takes precedence and keeps the same-origin storage proxy", () => {
  strictEqual(resolveQuickCashBanner("/api/public/asset/123-quickcash.png"), "/api/public/asset/123-quickcash.png");
});

test("removing the admin image restores the original banner", () => {
  strictEqual(resolveQuickCashBanner(""), quickcashBannerUrl);
});