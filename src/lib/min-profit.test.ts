import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { customPriceProfitable, minProfitFloor } from "./min-profit";

describe("minProfitFloor", () => {
  test("floor for supplier cost 150 is 202.5 (35% profit)", () => {
    strictEqual(minProfitFloor(150), 202.5);
  });
  test("no supplier cost means no floor", () => {
    strictEqual(minProfitFloor(0), 0);
  });
});

describe("customPriceProfitable", () => {
  test("custom price 150 is unprofitable when supplier cost becomes 150", () => {
    strictEqual(customPriceProfitable(150, 150), false);
  });
  test("custom price 180 is unprofitable when supplier cost is 150", () => {
    strictEqual(customPriceProfitable(180, 150), false);
  });
  test("custom price 250 stays profitable when supplier cost is 150", () => {
    strictEqual(customPriceProfitable(250, 150), true);
  });
  test("custom price exactly at the floor stays profitable", () => {
    strictEqual(customPriceProfitable(202.5, 150), true);
  });
});
