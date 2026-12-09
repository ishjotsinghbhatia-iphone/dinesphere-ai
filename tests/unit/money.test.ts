import { describe, it, expect } from "vitest";
import {
  multiplyPaise,
  paiseToRupees,
  percentOfPaise,
  rupeesToPaise,
} from "@/lib/billing/money";

describe("Decimal-Safe INR Paise Arithmetic", () => {
  it("avoids floating point drift on classic IEEE-754 edge cases", () => {
    const totalPaise = rupeesToPaise(0.1) + rupeesToPaise(0.2);
    expect(totalPaise).toBe(30);
    expect(paiseToRupees(totalPaise)).toBe(0.3);
  });

  it("calculates GST (2.5% CGST + 2.5% SGST) accurately in paise", () => {
    const subtotalPaise = multiplyPaise(rupeesToPaise(219), 2); // ₹438.00
    expect(subtotalPaise).toBe(43800);

    const cgst = percentOfPaise(subtotalPaise, 2.5);
    const sgst = percentOfPaise(subtotalPaise, 2.5);
    expect(cgst).toBe(1095); // ₹10.95
    expect(sgst).toBe(1095); // ₹10.95
    expect(paiseToRupees(subtotalPaise + cgst + sgst)).toBe(459.9);
  });

  it("rounds half-up accurately for odd paise percentages", () => {
    const cgst = percentOfPaise(rupeesToPaise(249), 2.5); // 24900 * 250 / 10000 = 622.5 -> 623
    expect(cgst).toBe(623);
    expect(paiseToRupees(cgst)).toBe(6.23);
  });
});
