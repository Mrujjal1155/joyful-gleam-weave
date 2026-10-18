import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { couponDiscount } from "./coupon-discount";

describe("per-piece fixed coupons", () => {
  test("190 minus 40 costs 150 for one piece", () => {
    strictEqual(190 - couponDiscount("fixed", 40, 190, 1), 150);
  });
  test("ten pieces each receive 40 off, costing 1500 instead of 1900", () => {
    strictEqual(couponDiscount("fixed", 40, 1900, 10), 400);
    strictEqual(1900 - couponDiscount("fixed", 40, 1900, 10), 1500);
  });
  test("the saved 0.38 USD discount applies to all ten pieces", () => {
    strictEqual(couponDiscount("fixed", 0.38, 19, 10), 3.8);
  });
  test("fixed discounts cannot exceed the eligible subtotal", () => {
    strictEqual(couponDiscount("fixed", 40, 300, 10), 300);
  });
  test("percentage discounts remain proportional to subtotal", () => {
    strictEqual(couponDiscount("percent", 10, 1900, 10), 190);
  });
});