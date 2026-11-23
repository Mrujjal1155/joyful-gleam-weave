import { describe, test } from "node:test";
import { strictEqual, deepStrictEqual, throws } from "node:assert";
import { parseStock } from "./inhouse-stock";

describe("in-house import formats", () => {
  test("one item per line preserves codes", () => { deepStrictEqual(parseStock("CODE-1\r\nCODE-2", "lines").map((i) => i.content), ["CODE-1", "CODE-2"]); });
  test("email password keeps password colons", () => { strictEqual(parseStock("user@example.com:pass:word", "email-password")[0]?.content, "Email: user@example.com\nPassword: pass:word"); });
  test("pipe format keeps notes", () => { strictEqual(parseStock("user@example.com | pw | 30 days", "pipe")[0]?.content, "Email: user@example.com\nPassword: pw\nNote: 30 days"); });
  test("CSV handles quoted commas and headers", () => { strictEqual(parseStock('email,password,note\nuser@example.com,"p,w","30 days"', "csv")[0]?.content, "Email: user@example.com\nPassword: p,w\nNote: 30 days"); });
  test("multi-line block delivers each account together", () => { strictEqual(parseStock("Email: a@example.com\nPassword: pw\n---\nCODE-2", "blocks").length, 2); });
  test("JSON accepts objects and codes", () => { strictEqual(parseStock('[{"email":"user@example.com","password":"pw"},"CODE-1"]', "json").length, 2); });
  test("auto detect accepts all reference formats", () => {
    for (const input of ["CODE-1\nCODE-2", "user@example.com:pw", "user@example.com | pw | note", "user@example.com,pw,note", "CODE-1\n---\nCODE-2", '["CODE-1","CODE-2"]']) strictEqual(parseStock(input, "auto").length > 0, true);
  });
});

describe("stock identity rules", () => {
  test("same account cannot be added in a different format or password", () => {
    const colon = parseStock("User@example.com:old", "email-password")[0];
    const pipe = parseStock("user@example.com | changed | note", "pipe")[0];
    const json = parseStock('[{"email":"user@example.com","password":"different"}]', "json")[0];
    strictEqual(colon?.identity, "email:user@example.com");
    strictEqual(pipe?.identity, colon?.identity); strictEqual(json?.identity, colon?.identity);
  });
  test("same plain code is deduplicated across line and block formats", () => { strictEqual(parseStock(" CODE-1 ", "lines")[0]?.identity, parseStock("CODE-1", "blocks")[0]?.identity); });
  test("malformed accounts are rejected", () => { throws(() => parseStock("user@example.com", "email-password")); });
  test("malformed JSON is rejected", () => { throws(() => parseStock('["CODE-1",]', "json")); });
});