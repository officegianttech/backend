import bcrypt from "bcryptjs";
import { connectDatabase } from "../shared/config/db.js";
import { StaffModel } from "../modules/identity/models/staff.js";
import { StaffSessionModel } from "../modules/identity/models/staff-session.js";
import {
  getSystemRoleBySlug,
  seedSystemRoles,
} from "../modules/identity/services/role-seed.js";

const DEFAULT_EMAIL = "officegianttech@gmail.com";
const DEFAULT_PASSWORD = "$Password123";
const DEFAULT_FIRST_NAME = "Freedom";
const DEFAULT_LAST_NAME = "Emenezie";

async function main() {
  await connectDatabase();

  const seededRoles = await seedSystemRoles();
  const superadminRole = await getSystemRoleBySlug("superadmin");

  const email = (process.env.STAFF_SEED_EMAIL ?? DEFAULT_EMAIL)
    .trim()
    .toLowerCase();
  const password = process.env.STAFF_SEED_PASSWORD ?? DEFAULT_PASSWORD;
  const firstName = process.env.STAFF_SEED_FIRST_NAME ?? DEFAULT_FIRST_NAME;
  const lastName = process.env.STAFF_SEED_LAST_NAME ?? DEFAULT_LAST_NAME;
  const passwordHash = await bcrypt.hash(password, 12);

  const existing = await StaffModel.findOne({ email });
  if (existing) {
    await StaffSessionModel.deleteMany({ staffId: existing._id });
  }

  const staff = await StaffModel.findOneAndUpdate(
    { email },
    {
      $set: {
        email,
        passwordHash,
        firstName,
        lastName,
        status: "active",
        roleId: superadminRole._id,
      },
      $unset: {
        roles: 1,
      },
    },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
    },
  );

  console.log(
    `Roles ready: ${seededRoles.map((role) => role.slug).join(", ")}`,
  );
  console.log(`Staff ready: ${staff.email} (role=${superadminRole.slug})`);
  process.exit(0);
}

main().catch((error) => {
  console.error("Staff seed failed:", error);
  process.exit(1);
});
