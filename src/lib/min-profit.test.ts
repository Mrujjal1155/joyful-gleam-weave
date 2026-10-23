import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { enforceMinProfit } from "./min-profit";

describe("enforceMinProfit", () => {
  test("raises a custom price of 150 to 202.5 when supplier cost becomes 150", () => {
    strictEqual(enforceMinProfit(150, 150), 202.5);
  });
  test("keeps a custom price that already gives at least 35% profit", () => {
    strictEqual(enforceMinProfit(250, 150), 250);
  });
  test("raises a price that gives less than 35% profit", () => {
    strictEqual(enforceMinProfit(180, 150), 202.5);
  });
});
