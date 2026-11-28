import { describe, expect, it } from "vitest";
import { canAddMedicine, duplicateSalts, expiryAlertFor, lastDayOfMonth, needsRefill } from "../src/index.js";

describe("alerts", () => {
  it("treats MM/YYYY expiry as usable through month end", () => {
    expect(lastDayOfMonth("2027-02-01")).toBe("2027-02-28");
    expect(expiryAlertFor("2026-12-01", "2026-11-28")).toBe(null); // 33 days to 31 Dec
    expect(expiryAlertFor("2026-12-01", "2026-12-01")).toBe("expiry_30");
    expect(expiryAlertFor("2026-12-01", "2026-12-25")).toBe("expiry_7");
    expect(expiryAlertFor("2026-12-01", "2026-12-31")).toBe("expiry_7");
    expect(expiryAlertFor("2026-12-01", "2027-01-01")).toBe("expired");
  });

  it("flags refill at 5 days of stock or less", () => {
    expect(needsRefill(10, 2)).toBe(true);
    expect(needsRefill(12, 2)).toBe(false);
    expect(needsRefill(null, 2)).toBe(false);
  });

  it("finds duplicate salts across medicines", () => {
    const d = duplicateSalts([
      { id: "a", salts: ["Paracetamol"] },
      { id: "b", salts: ["paracetamol ", "Caffeine"] },
      { id: "c", salts: ["Telmisartan"] },
    ]);
    expect([...d.entries()]).toEqual([["paracetamol", ["a", "b"]]]);
  });

  it("enforces the free plan medicine cap", () => {
    expect(canAddMedicine("free", 2)).toBe(true);
    expect(canAddMedicine("free", 3)).toBe(false);
    expect(canAddMedicine("family", 300)).toBe(true);
  });
});
