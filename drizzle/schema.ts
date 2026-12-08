// Asokoro Estate Store Management System tables (PostgreSQL via Drizzle).
// Local dev runs them on PGlite and hosted deploys on Postgres.
//
// Every table carries `org_id`. Actions scope all reads/writes to the active
// org from the request context, falling back to the shared estate scope
// (see `resolveStoreScope` in `server/db.ts`). Stock levels are protected by CHECK
// constraints so they can never go negative, and transactions carry a unique
// (org_id, reference) key so a replayed receipt/issue is never applied twice.

import { sql } from "drizzle-orm";
import {
  check,
  doublePrecision,
  index,
  integer,
  numeric,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const isoNow = sql`to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

/** App-level store roles. `source = 'seed'` rows are display-only history and never grant access. */
export const storeUsers = pgTable(
  "store_users",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    email: text("email").notNull(),
    role: text("role").notNull(), // admin | storekeeper | site_manager | viewer
    source: text("source").notNull().default("member"), // member | seed
    createdAt: text("created_at").notNull().default(isoNow),
  },
  (t) => [
    uniqueIndex("store_users_org_email_uq").on(t.orgId, t.email),
    check(
      "store_users_role_ck",
      sql`${t.role} in ('admin','storekeeper','site_manager','viewer')`,
    ),
    check("store_users_source_ck", sql`${t.source} in ('member','seed')`),
  ],
);

export const storeSuppliers = pgTable(
  "store_suppliers",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    name: text("name").notNull(),
    contact: text("contact").notNull().default(""),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    createdAt: text("created_at").notNull().default(isoNow),
  },
  (t) => [index("store_suppliers_org_idx").on(t.orgId)],
);

export const storeBuildings = pgTable(
  "store_buildings",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    name: text("name").notNull(),
    location: text("location").notNull().default(""),
    status: text("status").notNull().default("active"), // planning | active | completed
    createdAt: text("created_at").notNull().default(isoNow),
  },
  (t) => [
    index("store_buildings_org_idx").on(t.orgId),
    check(
      "store_buildings_status_ck",
      sql`${t.status} in ('planning','active','completed')`,
    ),
  ],
);

export const storeInventory = pgTable(
  "store_inventory",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    name: text("name").notNull(),
    sku: text("sku").notNull(),
    category: text("category").notNull().default("General"),
    unit: text("unit").notNull().default("pcs"),
    quantity: integer("quantity").notNull().default(0),
    minStock: integer("min_stock").notNull().default(0),
    unitPrice: numeric("unit_price", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (t) => [
    uniqueIndex("store_inventory_org_sku_uq").on(t.orgId, t.sku),
    check("store_inventory_quantity_ck", sql`${t.quantity} >= 0`),
    check("store_inventory_min_stock_ck", sql`${t.minStock} >= 0`),
    check("store_inventory_unit_price_ck", sql`${t.unitPrice} >= 0`),
  ],
);

export const storeRequisitions = pgTable(
  "store_requisitions",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    materialId: text("material_id")
      .notNull()
      .references(() => storeInventory.id),
    buildingId: text("building_id")
      .notNull()
      .references(() => storeBuildings.id),
    quantity: integer("quantity").notNull(),
    status: text("status").notNull().default("pending"), // pending | approved | issued
    requestedBy: text("requested_by").notNull(),
    approvedBy: text("approved_by"),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (t) => [
    index("store_requisitions_org_idx").on(t.orgId),
    check("store_requisitions_quantity_ck", sql`${t.quantity} > 0`),
    check(
      "store_requisitions_status_ck",
      sql`${t.status} in ('pending','approved','issued')`,
    ),
  ],
);

export const storeTransactions = pgTable(
  "store_transactions",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull(),
    type: text("type").notNull(), // receipt | issue
    materialId: text("material_id")
      .notNull()
      .references(() => storeInventory.id),
    buildingId: text("building_id").references(() => storeBuildings.id),
    supplierId: text("supplier_id").references(() => storeSuppliers.id),
    requisitionId: text("requisition_id").references(
      () => storeRequisitions.id,
    ),
    quantity: integer("quantity").notNull(),
    unitCost: doublePrecision("unit_cost"),
    userEmail: text("user_email").notNull(),
    reference: text("reference").notNull(),
    createdAt: text("created_at").notNull().default(isoNow),
  },
  (t) => [
    // Idempotency key: a replayed reference can never be processed twice.
    uniqueIndex("store_transactions_org_reference_uq").on(
      t.orgId,
      t.reference,
    ),
    index("store_transactions_org_created_idx").on(t.orgId, t.createdAt),
    check("store_transactions_quantity_ck", sql`${t.quantity} > 0`),
    check("store_transactions_type_ck", sql`${t.type} in ('receipt','issue')`),
  ],
);
