import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { couponDiscount } from "./coupon-discount";

describe("product-restricted fixed coupons (per piece)", () => {
  test("190 minus 40 costs 150 for one piece", () => {
    strictEqual(190 - couponDiscount("fixed", 40, 190, 1, true), 150);
  });
  test("ten pieces each receive 40 off, costing 1500 instead of 1900", () => {
    strictEqual(couponDiscount("fixed", 40, 1900, 10, true), 400);
    strictEqual(1900 - couponDiscount("fixed", 40, 1900, 10, true), 1500);
  });
  test("the saved 0.38 USD discount applies to all ten pieces", () => {
    strictEqual(couponDiscount("fixed", 0.38, 19, 10, true), 3.8);
  });
  test("fixed discounts cannot exceed the eligible subtotal", () => {
    strictEqual(couponDiscount("fixed", 40, 300, 10, true), 300);
  });
});

describe("any-product fixed coupons (flat off the total)", () => {
  test("40 off a 1900 order costs 1860 regardless of piece count", () => {
    strictEqual(1900 - couponDiscount("fixed", 40, 1900, 10, false), 1860);
    strictEqual(1900 - couponDiscount("fixed", 40, 1900, 1, false), 1860);
  });
  test("a flat discount larger than the total only removes the total", () => {
    strictEqual(couponDiscount("fixed", 40, 30, 10, false), 30);
  });
});

describe("percent coupons", () => {
  test("percentage discounts remain proportional to subtotal", () => {
    strictEqual(couponDiscount("percent", 10, 1900, 10), 190);
    strictEqual(couponDiscount("percent", 10, 1900, 1, true), 190);
  });
});
