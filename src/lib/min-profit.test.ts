import { describe, expect, it } from "vitest";
import { enforceMinProfit } from "./min-profit";

describe("enforceMinProfit", () => {
  it("raises a custom price of 150 to 202.5 when supplier cost becomes 150", () => {
    expect(enforceMinProfit(150, 150)).toBe(202.5);
  });
  it("keeps a custom price that already gives at least 35% profit", () => {
    expect(enforceMinProfit(250, 150)).toBe(250);
  });
  it("raises a price that gives less than 35% profit", () => {
    expect(enforceMinProfit(180, 150)).toBe(202.5);
  });
});
