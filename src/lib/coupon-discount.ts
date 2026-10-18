/**
 * Fixed coupon values are per unit only when the coupon is restricted to one product;
 * otherwise they are a flat amount off the whole order. Percentage values always apply
 * to the line subtotal.
 */
export function couponDiscount(type: string, value: number, subtotal: number, quantity: number, perPiece = false): number {
  const subtotalCents = Math.max(0, Math.round(subtotal * 100));
  const discountCents = type === "percent"
    ? Math.round(subtotalCents * value / 100)
    : perPiece
      ? Math.round(value * 100) * quantity
      : Math.round(value * 100);
  return Math.max(0, Math.min(discountCents, subtotalCents)) / 100;
}
