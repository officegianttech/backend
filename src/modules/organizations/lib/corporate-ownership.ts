import type { Types } from "mongoose";

export function isCorporateOwner(
  corporate: { ownerUserId?: Types.ObjectId | null },
  userId: Types.ObjectId,
) {
  return Boolean(corporate.ownerUserId && corporate.ownerUserId.equals(userId));
}
