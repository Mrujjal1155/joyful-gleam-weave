/** Fixed coupon values are per unit; percentage values apply to the line subtotal. */
export function couponDiscount(type: string, value: number, subtotal: number, quantity: number): number {
  const subtotalCents = Math.max(0, Math.round(subtotal * 100));
  const discountCents = type === "percent"
    ? Math.round(subtotalCents * value / 100)
    : Math.round(value * 100) * quantity;
  return Math.max(0, Math.min(discountCents, subtotalCents)) / 100;
}