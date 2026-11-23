import { describe, test } from "node:test";
import { strictEqual, throws } from "node:assert";
import { inhousePriceUsd, inhouseProductInput } from "./inhouse-product";

describe("in-house product validation", () => {
  const product = { name: "Own product", description: "", image_url: "", price_bdt: 670, order_theme: "default" };
  test("converts BDT sale prices without supplier markup", () => {
    strictEqual(inhousePriceUsd(670, 130), 5.15);
  });
  test("rejects missing exchange rates", () => {
    throws(() => inhousePriceUsd(670, 0));
  });
  test("rejects nonpositive sale prices", () => {
    strictEqual(inhouseProductInput.safeParse({ ...product, price_bdt: 0 }).success, false);
  });
  test("rejects unsafe image schemes", () => {
    strictEqual(inhouseProductInput.safeParse({ ...product, image_url: "javascript:alert(1)" }).success, false);
  });
  test("accepts same-origin uploaded images", () => {
    strictEqual(inhouseProductInput.safeParse({ ...product, image_url: "/api/public/asset/site-assets/product.png" }).success, true);
  });
});