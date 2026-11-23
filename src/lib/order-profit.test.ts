import { test } from "node:test";
import { strictEqual } from "node:assert";
import { estimateOrderProfit } from "./order-profit";

test("a positive custom-price margin is preserved: sale 770 minus cost 700", () => {
  strictEqual(estimateOrderProfit({ status: "completed", total: 770, quantity: 1 }, 700).profit, 70);
});
test("cost is multiplied by quantity and discounted stored total is used", () => {
  const result = estimateOrderProfit({ status: "paid", total: 1500, quantity: 10 }, 120);
  strictEqual(result.cost, 1200);
  strictEqual(result.profit, 300);
});
for (const status of ["pending", "failed", "cancelled", "refunded"]) {
  test(`${status} orders do not report earned profit`, () => {
    strictEqual(estimateOrderProfit({ status, total: 770, quantity: 1 }, 700).profit, 0);
  });
}
test("missing costs never invent a profit", () => {
  strictEqual(estimateOrderProfit({ status: "completed", total: 770, quantity: 1 }, null).profit, null);
});
test("losses remain negative", () => {
  strictEqual(estimateOrderProfit({ status: "completed", total: 670, quantity: 1 }, 700).profit, -30);
});
test("zero cost is valid for an in-house product", () => {
  strictEqual(estimateOrderProfit({ status: "completed", total: 10.40, quantity: 1 }, 0).profit, 10.40);
});