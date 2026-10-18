import { describe, expect, test } from "bun:test";
import { couponDiscount } from "./coupon-discount";

describe("per-piece fixed coupons", () => {
  test("190 minus 40 costs 150 for one piece", () => {
    expect(190 - couponDiscount("fixed", 40, 190, 1)).toBe(150);
  });
  test("ten pieces each receive 40 off, costing 1500 instead of 1900", () => {
    expect(couponDiscount("fixed", 40, 1900, 10)).toBe(400);
    expect(1900 - couponDiscount("fixed", 40, 1900, 10)).toBe(1500);
  });
  test("the saved 0.38 USD discount applies to all ten pieces", () => {
    expect(couponDiscount("fixed", 0.38, 19, 10)).toBe(3.8);
  });
  test("fixed discounts cannot exceed the eligible subtotal", () => {
    expect(couponDiscount("fixed", 40, 300, 10)).toBe(300);
  });
  test("percentage discounts remain proportional to subtotal", () => {
    expect(couponDiscount("percent", 10, 1900, 10)).toBe(190);
  });
});