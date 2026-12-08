export type AllocatableDeliveryLine = {
  fulfillmentId: string;
  productId: string;
  quantity: number;
};

export type AllocatableDelivery = {
  status: string;
  lines: AllocatableDeliveryLine[];
};

export function deliveryLineKey(fulfillmentId: string, productId: string) {
  return `${fulfillmentId}:${productId}`;
}

/** Qty already on non-cancelled batches, keyed by fulfillment + product. */
export function allocatedQtyByLine(
  deliveries: AllocatableDelivery[],
): Map<string, number> {
  const allocated = new Map<string, number>();
  for (const delivery of deliveries) {
    if (delivery.status === "cancelled") continue;
    for (const line of delivery.lines) {
      const key = deliveryLineKey(line.fulfillmentId, line.productId);
      allocated.set(key, (allocated.get(key) ?? 0) + line.quantity);
    }
  }
  return allocated;
}

export function remainingQty(
  ordered: number,
  allocated: number,
): number {
  return Math.max(0, ordered - allocated);
}
