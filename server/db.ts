// App data layer — the DB client plus the Store Management access helpers and
// row mappers shared by `actions/list-store.ts` and `actions/create-store-record.ts`.
import { fail } from "@agent-native/core/action";
import { createGetDb } from "@agent-native/core/db";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { and, desc, eq, sql } from "drizzle-orm";
import * as schema from "../drizzle/schema";

export const getDb = createGetDb(schema);
export { schema };

// ---------------------------------------------------------------------------
// Identity, scope and roles
// ---------------------------------------------------------------------------

export type StoreRole = "admin" | "storekeeper" | "site_manager" | "viewer";
export const STORE_ROLES = [
  "admin",
  "storekeeper",
  "site_manager",
  "viewer",
] as const;

/** Scope used when the request carries no org id (also where the seed lives). */
export const SHARED_STORE_SCOPE = "asokoro-estate";

export interface StoreCaller {
  email: string;
  orgId: string;
  role: StoreRole;
}

/**
 * Resolve the caller from the server-side request context (never from client
 * input) and their role. Fails closed: unauthenticated -> 401, no role -> 403.
 *
 * Only `source = 'member'` rows grant access; seed rows are display-only.
 * Bootstrap: when the scope has no member admin yet, the first authenticated
 * caller becomes admin (serialised with an advisory lock). If the server env
 * `STORE_ADMIN_EMAILS` (comma-separated) is set, only those emails may bootstrap.
 */
export async function requireStoreCaller(): Promise<StoreCaller> {
  const email = getRequestUserEmail()?.trim().toLowerCase();
  if (!email) fail("Not authenticated", { statusCode: 401 });
  const orgId = getRequestOrgId() || SHARED_STORE_SCOPE;
  const db = getDb();

  const [existing] = await db
    .select({ role: schema.storeUsers.role })
    .from(schema.storeUsers)
    .where(
      and(
        eq(schema.storeUsers.orgId, orgId),
        eq(schema.storeUsers.email, email),
        eq(schema.storeUsers.source, "member"),
      ),
    )
    .limit(1);
  if (existing) return { email, orgId, role: existing.role as StoreRole };

  // config-ok: server-only bootstrap allow-list, never sent to the client.
  const allow = (process.env.STORE_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (allow.length && !allow.includes(email)) {
    fail("You do not have access to this store", { statusCode: 403 });
  }

  const role = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"store-bootstrap:" + orgId}))`);
    const [admin] = await tx
      .select({ id: schema.storeUsers.id })
      .from(schema.storeUsers)
      .where(
        and(
          eq(schema.storeUsers.orgId, orgId),
          eq(schema.storeUsers.source, "member"),
          eq(schema.storeUsers.role, "admin"),
        ),
      )
      .limit(1);
    if (admin) return null;
    await tx
      .insert(schema.storeUsers)
      .values({
        id: crypto.randomUUID(),
        orgId,
        email,
        role: "admin",
        source: "member",
      })
      .onConflictDoUpdate({
        target: [schema.storeUsers.orgId, schema.storeUsers.email],
        set: { role: "admin", source: "member" },
      });
    return "admin" as const;
  });
  if (!role) fail("You do not have access to this store", { statusCode: 403 });
  return { email, orgId, role };
}

export function assertStoreRole(caller: StoreCaller, allowed: StoreRole[]) {
  if (!allowed.includes(caller.role)) {
    fail(`Role '${caller.role}' is not permitted to perform this action`, {
      statusCode: 403,
    });
  }
}

// ---------------------------------------------------------------------------
// Row mappers (camelCase shapes the frontend expects)
// ---------------------------------------------------------------------------

export const inventoryShape = {
  id: schema.storeInventory.id,
  name: schema.storeInventory.name,
  sku: schema.storeInventory.sku,
  category: schema.storeInventory.category,
  unit: schema.storeInventory.unit,
  quantity: schema.storeInventory.quantity,
  minStock: schema.storeInventory.minStock,
  unitPrice: schema.storeInventory.unitPrice,
};

export function mapInventory(r: {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  quantity: number;
  minStock: number;
  unitPrice: string;
}) {
  return { ...r, unitPrice: Number(r.unitPrice) };
}

export const supplierShape = {
  id: schema.storeSuppliers.id,
  name: schema.storeSuppliers.name,
  contact: schema.storeSuppliers.contact,
  phone: schema.storeSuppliers.phone,
  email: schema.storeSuppliers.email,
};

export const buildingShape = {
  id: schema.storeBuildings.id,
  name: schema.storeBuildings.name,
  location: schema.storeBuildings.location,
  status: schema.storeBuildings.status,
};

type Db = ReturnType<typeof getDb>;
type DbOrTx = Pick<Db, "select">;

export async function loadTransactions(
  db: DbOrTx,
  orgId: string,
  opts: { id?: string; limit?: number } = {},
) {
  const t = schema.storeTransactions;
  const rows = await db
    .select({
      id: t.id,
      type: t.type,
      materialId: t.materialId,
      materialName: schema.storeInventory.name,
      quantity: t.quantity,
      buildingId: t.buildingId,
      buildingName: schema.storeBuildings.name,
      userEmail: t.userEmail,
      date: t.createdAt,
      reference: t.reference,
    })
    .from(t)
    .innerJoin(schema.storeInventory, eq(schema.storeInventory.id, t.materialId))
    .leftJoin(schema.storeBuildings, eq(schema.storeBuildings.id, t.buildingId))
    .where(
      and(eq(t.orgId, orgId), opts.id ? eq(t.id, opts.id) : undefined),
    )
    .orderBy(desc(t.createdAt), desc(t.id))
    .limit(opts.limit ?? 1000);
  return rows.map((r) => ({
    ...r,
    buildingId: r.buildingId ?? "",
    buildingName: r.buildingName ?? "",
  }));
}

export async function loadRequisitions(
  db: DbOrTx,
  orgId: string,
  opts: { id?: string; limit?: number } = {},
) {
  const q = schema.storeRequisitions;
  return db
    .select({
      id: q.id,
      materialId: q.materialId,
      materialName: schema.storeInventory.name,
      quantity: q.quantity,
      buildingId: q.buildingId,
      buildingName: schema.storeBuildings.name,
      status: q.status,
      requestedBy: q.requestedBy,
      date: q.createdAt,
    })
    .from(q)
    .innerJoin(schema.storeInventory, eq(schema.storeInventory.id, q.materialId))
    .innerJoin(schema.storeBuildings, eq(schema.storeBuildings.id, q.buildingId))
    .where(and(eq(q.orgId, orgId), opts.id ? eq(q.id, opts.id) : undefined))
    .orderBy(desc(q.createdAt), desc(q.id))
    .limit(opts.limit ?? 1000);
}
