import { describe, expect, it } from "vitest";
import { formatMoney as formatMoneyFromFormat } from "@/lib/format";
import {
  centsOf,
  centsToText,
  formatDollars,
  formatMoney,
  MONEY_MAX_CENTS,
  parseHundredths,
  parseMoney,
} from "@/lib/money";

describe("parseMoney", () => {
  it.each([
    ["120", 12000],
    ["120.5", 12050],
    ["120.50", 12050],
    ["0.01", 1],
    [" 45.00 ", 4500],
    ["0120", 12000],
    ["99999999.99", MONEY_MAX_CENTS],
  ])("reads %j as %i cents", (text, cents) => {
    expect(parseMoney(text)).toEqual({ ok: true, value: cents });
  });

  it.each([
    ["", "required"],
    ["   ", "required"],
    ["0", "notPositive"],
    ["0.00", "notPositive"],
    ["-1", "notPositive"],
    ["-5", "notPositive"],
    ["-0.5", "notPositive"],
    ["12.345", "decimals"],
    ["1e3", "invalid"],
    ["abc", "invalid"],
    ["1,200", "invalid"],
    [".5", "invalid"],
    ["5.", "invalid"],
    ["+5", "invalid"],
    ["0x10", "invalid"],
    ["Infinity", "invalid"],
    ["NaN", "invalid"],
    ["100000000", "tooLarge"],
    ["99999999.999", "decimals"],
    ["9".repeat(400), "tooLarge"],
  ])("refuses %j (%s)", (text, problem) => {
    expect(parseMoney(text)).toEqual({ ok: false, problem });
  });
});

describe("parseHundredths", () => {
  it("reads zero and any size up to 13 whole digits", () => {
    expect(parseHundredths("0")).toEqual({ ok: true, value: 0 });
    expect(parseHundredths("2.5")).toEqual({ ok: true, value: 250 });
    expect(parseHundredths("100")).toEqual({ ok: true, value: 10000 });
    expect(parseHundredths("9999999999999.99")).toEqual({
      ok: true,
      value: 999999999999999,
    });
    expect(parseHundredths("10000000000000")).toEqual({
      ok: false,
      problem: "tooLarge",
    });
  });

  it("says a minus sign is negative", () => {
    expect(parseHundredths("-1")).toEqual({ ok: false, problem: "negative" });
  });
});

describe("centsToText and formatMoney", () => {
  it("writes cents as Prisma's decimal text", () => {
    expect(centsToText(12000)).toBe("120.00");
    expect(centsToText(5)).toBe("0.05");
    expect(centsToText(0)).toBe("0.00");
    expect(centsToText(MONEY_MAX_CENTS)).toBe("99999999.99");
  });

  it.each([
    [120000, "1,200.00"],
    [12000, "120.00"],
    [0, "0.00"],
    [113, "1.13"],
    [100000000, "1,000,000.00"],
    [MONEY_MAX_CENTS, "99,999,999.99"],
  ])("formats %i cents as %s", (cents, text) => {
    expect(formatMoney(cents)).toBe(text);
  });

  it("is the same function in format.ts", () => {
    expect(formatMoneyFromFormat).toBe(formatMoney);
  });

  it("refuses what isn't a whole number of cents", () => {
    expect(() => formatMoney(1.5)).toThrow();
    expect(() => centsToText(-1)).toThrow();
    expect(() => formatDollars(-5)).toThrow();
  });

  it.each([
    [157500, "$1,575.00"],
    [0, "$0.00"],
    [14613, "$146.13"],
  ])("formats %i cents for a card as %s", (cents, text) => {
    expect(formatDollars(cents)).toBe(text);
  });
});

describe("centsOf", () => {
  it("reads a saved decimal through its two-decimal text", () => {
    expect(centsOf({ toFixed: () => "1200.00" })).toBe(120000);
    expect(centsOf("0.00")).toBe(0);
    expect(centsOf("12.5")).toBe(1250);
  });
});
