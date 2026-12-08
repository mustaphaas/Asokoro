import { defineAction, fail } from "@agent-native/core/action";
import { z } from "zod";

import {
  assertStoreRole,
  getDb,
  requireStoreCaller,
  schema,
  STORE_ROLES,
} from "../server/db";

export default defineAction({
  description:
    "Admin only: grant or change a store role (admin, storekeeper, site_manager, viewer) for a user email in the caller's org scope.",
  schema: z.object({
    email: z.string().trim().toLowerCase().email().max(200),
    role: z.enum(STORE_ROLES),
  }),
  run: async ({ email, role }) => {
    const caller = await requireStoreCaller();
    assertStoreRole(caller, ["admin"]);
    if (email === caller.email) {
      fail("You cannot change your own role", { statusCode: 400 });
    }
    const [row] = await getDb()
      .insert(schema.storeUsers)
      .values({
        id: crypto.randomUUID(),
        orgId: caller.orgId,
        email,
        role,
        source: "member",
      })
      .onConflictDoUpdate({
        target: [schema.storeUsers.orgId, schema.storeUsers.email],
        set: { role, source: "member" },
      })
      .returning({
        id: schema.storeUsers.id,
        email: schema.storeUsers.email,
        role: schema.storeUsers.role,
      });
    return row;
  },
});
