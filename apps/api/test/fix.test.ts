import { describe, expect, it } from "vitest";
import { parseExpiry, parseFix } from "../src/conversation/fix.js";

describe("parseExpiry", () => {
  it.each([
    ["08/2027", "2027-08"],
    ["8-27", "2027-08"],
    ["08.2027", "2027-08"],
    ["Aug 2027", "2027-08"],
    ["aug-27", "2027-08"],
    ["DEC. 26", "2026-12"],
  ])("%s -> %s", (input, out) => expect(parseExpiry(input)).toBe(out));
  it.each(["13/2027", "12/08/2027", "soon", "00/27"])("rejects %s", (input) => expect(parseExpiry(input)).toBeNull());
});

describe("parseFix", () => {
  it("reads field corrections in three languages", () => {
    expect(parseFix("expiry 08/2027")).toEqual({ field: "expiry", value: "2027-08" });
    expect(parseFix("Batch: ab1234")).toEqual({ field: "batch", value: "ab1234" });
    expect(parseFix("name Telma 40")).toEqual({ field: "name", value: "Telma 40" });
    expect(parseFix("pieces 10")).toEqual({ field: "pieces", value: 10 });
    expect(parseFix("बैच AB12")).toEqual({ field: "batch", value: "AB12" });
    expect(parseFix("মেয়াদ 08/2027")).toEqual({ field: "expiry", value: "2027-08" });
    expect(parseFix("hello")).toBeNull();
    expect(parseFix("expiry tomorrow")).toBeNull();
  });
});
