/**
 * Decimal-safe Indian Rupee (INR) arithmetic using integer paise (1 INR = 100 paise).
 * Eliminates floating-point precision drift across taxes, discounts, and order totals.
 */

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) {
    throw new Error(`Invalid monetary value: ${rupees}`);
  }
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  if (!Number.isInteger(paise)) {
    throw new Error(`Paise value must be an integer, received: ${paise}`);
  }
  return Number((paise / 100).toFixed(2));
}

export function multiplyPaise(unitPaise: number, quantity: number): number {
  if (!Number.isInteger(unitPaise) || !Number.isInteger(quantity)) {
    throw new Error("multiplyPaise requires integer unitPaise and quantity");
  }
  return unitPaise * quantity;
}

/**
 * Computes percentage of an integer paise amount using round-half-up arithmetic.
 * Example: percentOfPaise(24900, 2.5) => 623 paise (₹6.23)
 */
export function percentOfPaise(amountPaise: number, percent: number): number {
  if (!Number.isInteger(amountPaise) || !Number.isFinite(percent)) {
    throw new Error("Invalid arguments to percentOfPaise");
  }
  const basisPoints = Math.round(percent * 100); // 2.50% -> 250 bps
  return Math.round((amountPaise * basisPoints) / 10000);
}
