/** Matches the marketplace cart: VAT on (subtotal − discount), shipping after. */
export const MARKETPLACE_VAT_RATE = 0.075;
export const MARKETPLACE_SHIPPING_FEE = 3_000;

export function marketplaceShipping(itemCount: number) {
  return itemCount > 0 ? MARKETPLACE_SHIPPING_FEE : 0;
}

export function marketplaceVat(taxableSubtotal: number) {
  return Math.round(Math.max(0, taxableSubtotal) * MARKETPLACE_VAT_RATE);
}

export function marketplaceOrderMoney(input: {
  subtotal: number;
  discount?: number;
  itemCount: number;
}) {
  const subtotal = Math.max(0, Math.round(input.subtotal));
  const discount = Math.min(subtotal, Math.max(0, Math.round(input.discount ?? 0)));
  const taxable = Math.max(0, subtotal - discount);
  const vat = marketplaceVat(taxable);
  const shipping = marketplaceShipping(input.itemCount);
  return {
    subtotal,
    discount,
    vat,
    shipping,
    total: taxable + vat + shipping,
  };
}
