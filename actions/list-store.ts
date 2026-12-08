import { defineAction } from "@agent-native/core/action";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import {
  buildingShape,
  getDb,
  inventoryShape,
  loadRequisitions,
  loadTransactions,
  mapInventory,
  requireStoreCaller,
  schema,
  supplierShape,
} from "../server/db";

export default defineAction({
  description:
    "List the Asokoro Estate store data (inventory, suppliers, buildings, transactions, requisitions, users) for the caller's org scope.",
  schema: z.object({}),
  http: { method: "GET" },
  run: async () => {
    // Fails closed: 401 when unauthenticated, 403 when the caller has no store role.
    const caller = await requireStoreCaller();
    const { orgId } = caller;
    const db = getDb();

    const [inventory, suppliers, buildings, transactions, requisitions, users] =
      await Promise.all([
        db
          .select(inventoryShape)
          .from(schema.storeInventory)
          .where(eq(schema.storeInventory.orgId, orgId))
          .orderBy(asc(schema.storeInventory.name)),
        db
          .select(supplierShape)
          .from(schema.storeSuppliers)
          .where(eq(schema.storeSuppliers.orgId, orgId))
          .orderBy(asc(schema.storeSuppliers.name)),
        db
          .select(buildingShape)
          .from(schema.storeBuildings)
          .where(eq(schema.storeBuildings.orgId, orgId))
          .orderBy(asc(schema.storeBuildings.name)),
        loadTransactions(db, orgId, { limit: 500 }),
        loadRequisitions(db, orgId, { limit: 500 }),
        db
          .select({
            id: schema.storeUsers.id,
            email: schema.storeUsers.email,
            role: schema.storeUsers.role,
          })
          .from(schema.storeUsers)
          .where(eq(schema.storeUsers.orgId, orgId))
          .orderBy(asc(schema.storeUsers.email)),
      ]);

    return {
      inventory: inventory.map(mapInventory),
      suppliers,
      buildings,
      transactions,
      requisitions,
      // Only admins see the full user directory; everyone else sees themselves.
      users:
        caller.role === "admin"
          ? users
          : users.filter((u) => u.email === caller.email),
    };
  },
});
