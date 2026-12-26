import { describe, expect, it } from "vitest";
import { formatMoney, parseAmountToCents } from "../money";

describe("parseAmountToCents", () => {
  it("parses standard and EU phone keyboard formats", () => {
    expect(parseAmountToCents("45")).toBe(4500);
    expect(parseAmountToCents("45.5")).toBe(4550);
    expect(parseAmountToCents("45,50")).toBe(4550);
    expect(parseAmountToCents("1,234.56")).toBe(123456);
    expect(parseAmountToCents("1.234,56")).toBe(123456);
    expect(parseAmountToCents("1,200")).toBe(120000);
    expect(parseAmountToCents("€ 12.99")).toBe(1299);
  });

  it("rejects zero, negative, and nonsense", () => {
    expect(parseAmountToCents("0")).toBeNull();
    expect(parseAmountToCents("-10")).toBeNull();
    expect(parseAmountToCents("abc")).toBeNull();
    expect(parseAmountToCents("")).toBeNull();
  });
});

describe("formatMoney", () => {
  it("omits .00 for whole numbers and shows 2 decimals otherwise", () => {
    expect(formatMoney(4500, "EUR")).toBe("€45");
    expect(formatMoney(4550, "EUR")).toBe("€45.50");
    expect(formatMoney(-2250, "USD", { signed: true })).toBe("−$22.50");
    expect(formatMoney(2250, "USD", { signed: true })).toBe("+$22.50");
  });
});
