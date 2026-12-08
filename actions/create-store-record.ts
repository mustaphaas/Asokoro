import { defineAction, fail } from "@agent-native/core/action";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import {
  assertStoreRole,
  buildingShape,
  getDb,
  inventoryShape,
  loadRequisitions,
  loadTransactions,
  mapInventory,
  requireStoreCaller,
  schema,
  supplierShape,
  type StoreCaller,
} from "../server/db";

const text = (max: number) => z.string().trim().min(1).max(max);
const optText = (max: number) => z.string().trim().max(max).default("");
const qty = z.number().int().min(1).max(1_000_000_000);
const id = z.string().trim().min(1).max(100);
const reference = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9._:/#-]+$/, "Only letters, digits and . _ : / # - allowed");

const dataSchemas = {
  inventory: z.object({
    name: text(200),
    sku: text(64),
    category: optText(100).transform((v) => v || "General"),
    unit: optText(30).transform((v) => v || "pcs"),
    quantity: z.number().int().min(0).max(1_000_000_000).default(0),
    minStock: z.number().int().min(0).max(1_000_000_000).default(0),
    unitPrice: z.number().min(0).max(1_000_000_000_000).default(0),
  }),
  supplier: z.object({
    name: text(200),
    contact: optText(200),
    phone: optText(50),
    email: z.union([z.literal(""), z.string().trim().email().max(200)]).default(""),
  }),
  building: z.object({
    name: text(200),
    location: optText(300),
    status: z.enum(["planning", "active", "completed"]).default("active"),
  }),
  receipt: z.object({
    materialId: id,
    quantity: qty,
    supplierId: id.optional(),
    unitCost: z.number().min(0).max(1_000_000_000_000).optional(),
    reference: reference.optional(),
  }),
  requisition: z.object({ materialId: id, buildingId: id, quantity: qty }),
  issue: z
    .object({
      materialId: id.optional(),
      buildingId: id.optional(),
      quantity: qty.optional(),
      requisitionId: id.optional(),
      reference: reference.optional(),
    })
    .refine(
      (d) => d.requisitionId || (d.materialId && d.buildingId && d.quantity),
      "materialId, buildingId and quantity are required unless requisitionId is given",
    ),
  approve: z.object({ requisitionId: id }),
} as const;

const TYPES = [
  "inventory",
  "supplier",
  "building",
  "receipt",
  "requisition",
  "issue",
  "approve",
] as const;
type RecordType = (typeof TYPES)[number];

const ROLES: Record<RecordType, Parameters<typeof assertStoreRole>[1]> = {
  inventory: ["admin", "storekeeper"],
  supplier: ["admin", "storekeeper"],
  building: ["admin", "storekeeper"],
  receipt: ["admin", "storekeeper"],
  issue: ["admin", "storekeeper"],
  requisition: ["admin", "storekeeper", "site_manager"],
  approve: ["admin"],
};

const now = () => new Date().toISOString();
const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const newRef = (prefix: string) =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomUUID()
    .slice(0, 6)
    .toUpperCase()}`;

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

async function mustFind<T>(row: Promise<T[]>, what: string): Promise<T> {
  const [r] = await row;
  if (!r) fail(`${what} not found`, { statusCode: 404 });
  return r;
}

const findMaterial = (tx: Tx, orgId: string, materialId: string) =>
  mustFind(
    tx
      .select({ id: schema.storeInventory.id })
      .from(schema.storeInventory)
      .where(
        and(
          eq(schema.storeInventory.id, materialId),
          eq(schema.storeInventory.orgId, orgId),
        ),
      )
      .limit(1),
    "Material",
  );

const findBuilding = (tx: Tx, orgId: string, buildingId: string) =>
  mustFind(
    tx
      .select({ id: schema.storeBuildings.id })
      .from(schema.storeBuildings)
      .where(
        and(
          eq(schema.storeBuildings.id, buildingId),
          eq(schema.storeBuildings.orgId, orgId),
        ),
      )
      .limit(1),
    "Building",
  );

/**
 * Insert a stock transaction exactly once and move stock atomically.
 * Replays of the same (org, reference) return the original row untouched.
 */
async function postStockTransaction(
  tx: Tx,
  caller: StoreCaller,
  t: {
    type: "receipt" | "issue";
    materialId: string;
    quantity: number;
    buildingId?: string | null;
    supplierId?: string | null;
    requisitionId?: string | null;
    unitCost?: number | null;
    reference: string;
  },
) {
  const txnId = newId("txn");
  const inserted = await tx
    .insert(schema.storeTransactions)
    .values({
      id: txnId,
      orgId: caller.orgId,
      type: t.type,
      materialId: t.materialId,
      buildingId: t.buildingId ?? null,
      supplierId: t.supplierId ?? null,
      requisitionId: t.requisitionId ?? null,
      quantity: t.quantity,
      unitCost: t.unitCost ?? null,
      userEmail: caller.email,
      reference: t.reference,
      createdAt: now(),
    })
    .onConflictDoNothing({
      target: [schema.storeTransactions.orgId, schema.storeTransactions.reference],
    })
    .returning({ id: schema.storeTransactions.id });

  if (!inserted.length) {
    const [dupe] = await tx
      .select({
        id: schema.storeTransactions.id,
        type: schema.storeTransactions.type,
      })
      .from(schema.storeTransactions)
      .where(
        and(
          eq(schema.storeTransactions.orgId, caller.orgId),
          eq(schema.storeTransactions.reference, t.reference),
        ),
      )
      .limit(1);
    if (!dupe || dupe.type !== t.type) {
      fail("Reference already used by a different transaction", {
        statusCode: 409,
      });
    }
    const [row] = await loadTransactions(tx, caller.orgId, { id: dupe.id });
    return { ...row, duplicate: true as const };
  }

  const inv = schema.storeInventory;
  const delta =
    t.type === "receipt"
      ? sql`${inv.quantity} + ${t.quantity}`
      : sql`${inv.quantity} - ${t.quantity}`;
  const moved = await tx
    .update(inv)
    .set({ quantity: delta, updatedAt: now() })
    .where(
      and(
        eq(inv.id, t.materialId),
        eq(inv.orgId, caller.orgId),
        // Never allow negative stock (the CHECK constraint is the backstop).
        t.type === "issue" ? sql`${inv.quantity} >= ${t.quantity}` : undefined,
      ),
    )
    .returning({ id: inv.id });
  if (!moved.length) {
    // Throwing rolls back the transaction row inserted above.
    fail("Insufficient stock for this issue", { statusCode: 409 });
  }

  const [row] = await loadTransactions(tx, caller.orgId, { id: txnId });
  return row;
}

export default defineAction({
  description:
    "Create a store record: inventory item, supplier, building, stock receipt, requisition, stock issue, or approve a requisition. Identity and org are derived server-side; receipts/issues are atomic and idempotent per `reference`.",
  schema: z.object({
    type: z.enum(TYPES),
    data: z.record(z.string(), z.unknown()),
  }),
  run: async ({ type, data: rawData }) => {
    const caller = await requireStoreCaller();
    assertStoreRole(caller, ROLES[type]);

    const parsed = dataSchemas[type].safeParse(rawData);
    if (!parsed.success) {
      fail(
        `Invalid ${type} data: ${parsed.error.issues
          .map((i) => `${i.path.join(".") || "data"}: ${i.message}`)
          .join("; ")}`,
        { statusCode: 400 },
      );
    }
    const d = parsed.data as any;
    const { orgId } = caller;
    const db = getDb();

    switch (type) {
      case "inventory": {
        const sku = String(d.sku).toUpperCase();
        const [row] = await db
          .insert(schema.storeInventory)
          .values({
            id: newId("inv"),
            orgId,
            name: d.name,
            sku,
            category: d.category,
            unit: d.unit,
            quantity: d.quantity,
            minStock: d.minStock,
            unitPrice: Number(d.unitPrice).toFixed(2),
            createdAt: now(),
            updatedAt: now(),
          })
          .onConflictDoNothing({
            target: [schema.storeInventory.orgId, schema.storeInventory.sku],
          })
          .returning(inventoryShape);
        if (!row) fail(`SKU '${sku}' already exists`, { statusCode: 409 });
        return mapInventory(row);
      }

      case "supplier": {
        const [row] = await db
          .insert(schema.storeSuppliers)
          .values({ id: newId("sup"), orgId, ...d, createdAt: now() })
          .returning(supplierShape);
        return row;
      }

      case "building": {
        const [row] = await db
          .insert(schema.storeBuildings)
          .values({ id: newId("bld"), orgId, ...d, createdAt: now() })
          .returning(buildingShape);
        return row;
      }

      case "receipt":
        return db.transaction(async (tx) => {
          await findMaterial(tx, orgId, d.materialId);
          if (d.supplierId) {
            await mustFind(
              tx
                .select({ id: schema.storeSuppliers.id })
                .from(schema.storeSuppliers)
                .where(
                  and(
                    eq(schema.storeSuppliers.id, d.supplierId),
                    eq(schema.storeSuppliers.orgId, orgId),
                  ),
                )
                .limit(1),
              "Supplier",
            );
          }
          return postStockTransaction(tx, caller, {
            type: "receipt",
            materialId: d.materialId,
            quantity: d.quantity,
            supplierId: d.supplierId,
            unitCost: d.unitCost,
            reference: d.reference ?? newRef("RCV"),
          });
        });

      case "requisition":
        return db.transaction(async (tx) => {
          await findMaterial(tx, orgId, d.materialId);
          await findBuilding(tx, orgId, d.buildingId);
          const reqId = newId("req");
          await tx.insert(schema.storeRequisitions).values({
            id: reqId,
            orgId,
            materialId: d.materialId,
            buildingId: d.buildingId,
            quantity: d.quantity,
            status: "pending",
            requestedBy: caller.email,
            createdAt: now(),
            updatedAt: now(),
          });
          const [row] = await loadRequisitions(tx, orgId, { id: reqId });
          return row;
        });

      case "approve":
        return db.transaction(async (tx) => {
          const q = schema.storeRequisitions;
          // Conditional update: only a pending requisition can be approved, once.
          const updated = await tx
            .update(q)
            .set({ status: "approved", approvedBy: caller.email, updatedAt: now() })
            .where(
              and(eq(q.id, d.requisitionId), eq(q.orgId, orgId), eq(q.status, "pending")),
            )
            .returning({ id: q.id });
          if (!updated.length) {
            const [existing] = await tx
              .select({ status: q.status })
              .from(q)
              .where(and(eq(q.id, d.requisitionId), eq(q.orgId, orgId)))
              .limit(1);
            if (!existing) fail("Requisition not found", { statusCode: 404 });
            fail(`Requisition is already ${existing.status}`, { statusCode: 409 });
          }
          const [row] = await loadRequisitions(tx, orgId, { id: d.requisitionId });
          return row;
        });

      case "issue":
        return db.transaction(async (tx) => {
          let { materialId, buildingId, quantity } = d as {
            materialId?: string;
            buildingId?: string;
            quantity?: number;
          };
          let ref: string | undefined = d.reference;

          if (d.requisitionId) {
            const q = schema.storeRequisitions;
            const req = await mustFind(
              tx
                .select({
                  materialId: q.materialId,
                  buildingId: q.buildingId,
                  quantity: q.quantity,
                })
                .from(q)
                .where(and(eq(q.id, d.requisitionId), eq(q.orgId, orgId)))
                .limit(1),
              "Requisition",
            );
            // The requisition is the source of truth for what gets issued.
            materialId = req.materialId;
            buildingId = req.buildingId;
            quantity = req.quantity;
            // One issue per requisition, so a replay is naturally deduplicated.
            ref ??= `ISS-${d.requisitionId}`;
          }

          await findMaterial(tx, orgId, materialId!);
          await findBuilding(tx, orgId, buildingId!);

          const result = await postStockTransaction(tx, caller, {
            type: "issue",
            materialId: materialId!,
            buildingId,
            quantity: quantity!,
            requisitionId: d.requisitionId,
            reference: ref ?? newRef("ISS"),
          });

          if (d.requisitionId && !("duplicate" in result)) {
            const q = schema.storeRequisitions;
            const closed = await tx
              .update(q)
              .set({ status: "issued", updatedAt: now() })
              .where(
                and(
                  eq(q.id, d.requisitionId),
                  eq(q.orgId, orgId),
                  eq(q.status, "approved"),
                ),
              )
              .returning({ id: q.id });
            // Rolls back the stock movement if the requisition was not approved
            // or was already issued.
            if (!closed.length) {
              fail("Requisition must be approved and not yet issued", {
                statusCode: 409,
              });
            }
          }
          return result;
        });
    }
  },
});
