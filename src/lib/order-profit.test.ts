import { test } from "node:test";
import { strictEqual } from "node:assert";
import { estimateOrderProfit, orderAccounting, sumAccounting, accountingDate, bangladeshDayStart } from "./order-profit";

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
test("saved purchase cost does not change when the catalogue price increases", () => {
  const result = orderAccounting({ status: "completed", total: 770, quantity: 1, unit_cost_usd: 700 }, 900);
  strictEqual(result.profit, 70);
  strictEqual(result.estimated, false);
});
test("shop total subtracts independent supplier and in-house costs", () => {
  const rows = [
    { status: "completed", total: 770, quantity: 1, unit_cost_usd: 700 },
    { status: "paid", total: 1500, quantity: 10, unit_cost_usd: 120 },
    { status: "failed", total: 500, quantity: 1, unit_cost_usd: 100 },
  ].map((r) => ({ ...r, ...orderAccounting(r, null) }));
  const result = sumAccounting(rows);
  strictEqual(result.revenue, 2270);
  strictEqual(result.cost, 1900);
  strictEqual(result.profit, 370);
});
test("unknown product costs make the total unknown rather than inflating profit", () => {
  const r = { status: "completed", total: 770, quantity: 1 };
  strictEqual(sumAccounting([{ ...r, ...orderAccounting(r, null) }]).profit, null);
});
test("today follows Bangladesh midnight and the payment date, not order creation", () => {
  const r = { status: "paid", total: 770, quantity: 1, created_at: "2026-11-22T17:00:00Z", paid_at: "2026-11-22T18:00:01Z" };
  strictEqual(bangladeshDayStart(Date.parse("2026-11-23T08:29:00Z")), Date.parse("2026-11-22T18:00:00Z"));
  strictEqual(accountingDate(r).toISOString(), "2026-11-22T18:00:01.000Z");
});
test("shop totals include orders beyond the 1000-row API page", () => {
  const r = { status: "completed", total: 770, quantity: 1, unit_cost_usd: 700 };
  const result = sumAccounting(Array.from({ length: 1568 }, () => ({ ...r, ...orderAccounting(r, null) })));
  strictEqual(result.profit, 109760);
  strictEqual(result.cost, 1097600);
});