import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { customPriceProfitable, minProfitFloor, resolveCustomPrice } from "./min-profit";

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
  test("custom price 180 stays profitable when supplier cost is 150", () => {
    strictEqual(customPriceProfitable(180, 150), true);
  });
  test("custom price 250 stays profitable when supplier cost is 150", () => {
    strictEqual(customPriceProfitable(250, 150), true);
  });
  test("custom price exactly at the floor stays profitable", () => {
    strictEqual(customPriceProfitable(202.5, 150), true);
  });
});

describe("resolveCustomPrice", () => {
  test("cost 700 and custom sale 770 keeps the 70 profit unchanged", () => {
    strictEqual(resolveCustomPrice(770, 700, 1050), 770);
  });
  test("cost and custom price both 770 switch to exactly 35%, not the default 50%", () => {
    strictEqual(resolveCustomPrice(770, 770, 1155), 1039.5);
  });
  test("a custom price below cost also switches to 35%", () => {
    strictEqual(resolveCustomPrice(700, 770, 1155), 1039.5);
  });
  test("an absent custom price preserves normal catalogue pricing", () => {
    strictEqual(resolveCustomPrice(null, 700, 1050), 1050);
  });
});
