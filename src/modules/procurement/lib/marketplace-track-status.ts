export const TRACK_STEP_IDS = [
  "confirmed",
  "processing",
  "dispatched",
  "delivered",
] as const;

export type TrackStepId = (typeof TRACK_STEP_IDS)[number];
export type TrackStepState = "done" | "current" | "upcoming";
export type TrackCurrentStatus = TrackStepId | "cancelled";

export type TrackDeliveryInput = {
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

export type TrackStep = {
  id: TrackStepId;
  title: string;
  at: string | null;
  state: TrackStepState;
};

const STEP_TITLES: Record<TrackStepId, string> = {
  confirmed: "Confirmed",
  processing: "Processing",
  dispatched: "Dispatched",
  delivered: "Delivered",
};

const PAID_BY_LABELS: Record<string, string> = {
  card: "Card",
  bank: "Bank",
  bank_transfer: "Bank transfer",
  ussd: "USSD",
  qr: "QR",
  mobile_money: "Mobile money",
  apple_pay: "Apple Pay",
};

function iso(value: Date | null | undefined) {
  return value ? new Date(value).toISOString() : null;
}

function minDate(dates: Date[]) {
  if (dates.length === 0) return null;
  return dates.reduce((earliest, date) =>
    date.getTime() < earliest.getTime() ? date : earliest,
  );
}

function maxDate(dates: Date[]) {
  if (dates.length === 0) return null;
  return dates.reduce((latest, date) =>
    date.getTime() > latest.getTime() ? date : latest,
  );
}

export function paidByLabel(channel: string | null | undefined) {
  const value = channel?.trim() ?? "";
  if (!value) return "";
  return PAID_BY_LABELS[value] ?? value.replaceAll("_", " ");
}

export function deriveMarketplaceTrackStatus(input: {
  orderStatus: string;
  placedAt: Date;
  settledAt: Date | null;
  deliveries: TrackDeliveryInput[];
}): {
  currentStatus: TrackCurrentStatus;
  steps: TrackStep[];
} {
  const confirmedAt = iso(input.settledAt ?? input.placedAt);
  const active = input.deliveries.filter(
    (delivery) => delivery.status !== "cancelled",
  );
  const leftWarehouse = active.filter(
    (delivery) =>
      delivery.status === "out_for_delivery" || delivery.status === "delivered",
  );
  const delivered = active.filter((delivery) => delivery.status === "delivered");
  const allDelivered = active.length > 0 && delivered.length === active.length;

  const processingAt = iso(
    minDate(active.map((delivery) => delivery.createdAt)) ??
      input.settledAt ??
      input.placedAt,
  );
  const dispatchedAt = iso(
    minDate(leftWarehouse.map((delivery) => delivery.updatedAt)),
  );
  const deliveredAt = allDelivered
    ? iso(maxDate(delivered.map((delivery) => delivery.updatedAt)))
    : null;

  if (input.orderStatus === "cancelled") {
    return {
      currentStatus: "cancelled",
      steps: [
        step("confirmed", "done", confirmedAt),
        step("processing", "upcoming", null),
        step("dispatched", "upcoming", null),
        step("delivered", "upcoming", null),
      ],
    };
  }

  const currentStatus: TrackCurrentStatus = allDelivered
    ? "delivered"
    : leftWarehouse.length > 0
      ? "dispatched"
      : "processing";

  return {
    currentStatus,
    steps: [
      step("confirmed", "done", confirmedAt),
      step(
        "processing",
        currentStatus === "processing" ? "current" : "done",
        processingAt,
      ),
      step(
        "dispatched",
        currentStatus === "delivered"
          ? "done"
          : currentStatus === "dispatched"
            ? "current"
            : "upcoming",
        currentStatus === "processing" ? null : dispatchedAt,
      ),
      step(
        "delivered",
        currentStatus === "delivered" ? "done" : "upcoming",
        deliveredAt,
      ),
    ],
  };
}

function step(
  id: TrackStepId,
  state: TrackStepState,
  at: string | null,
): TrackStep {
  return { id, title: STEP_TITLES[id], at, state };
}
