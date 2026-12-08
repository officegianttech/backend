import type { Types } from "mongoose";
import { MembershipModel } from "../../identity/models/membership.js";
import { CorporateModel } from "../models/corporate.js";
import { CorporateRoleModel } from "../models/corporate-role.js";
import {
  getCorporateSystemRole,
  seedCorporateRoles,
} from "./corporate-role-seed.js";

type BootstrapInput = {
  user: { _id: Types.ObjectId };
  membership: InstanceType<typeof MembershipModel>;
  corporate: InstanceType<typeof CorporateModel>;
};

/**
 * Backfills ownerUserId, system roles, and membership.roleId for corporates
 * created before RBAC landed.
 */
export async function ensureCorporateRbac(input: BootstrapInput) {
  const { user } = input;
  let { corporate, membership } = input;

  if (!corporate.ownerUserId) {
    corporate.set("ownerUserId", user._id);
    await corporate.save();
    corporate = (await CorporateModel.findById(corporate._id)) ?? corporate;
  }

  const roleCount = await CorporateRoleModel.countDocuments({
    corporateId: corporate._id,
    status: "active",
  });

  if (roleCount === 0) {
    await seedCorporateRoles(corporate._id);
  }

  if (!membership.roleId) {
    const administrator = await getCorporateSystemRole(
      corporate._id,
      "administrator",
    );
    membership.set("roleId", administrator._id);
    await membership.save();
    membership =
      (await MembershipModel.findById(membership._id)) ?? membership;
  }

  return { corporate, membership };
}
