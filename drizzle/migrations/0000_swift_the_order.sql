CREATE TABLE "store_buildings" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"name" text NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	CONSTRAINT "store_buildings_status_ck" CHECK ("store_buildings"."status" in ('planning','active','completed'))
);
--> statement-breakpoint
CREATE TABLE "store_inventory" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"name" text NOT NULL,
	"sku" text NOT NULL,
	"category" text DEFAULT 'General' NOT NULL,
	"unit" text DEFAULT 'pcs' NOT NULL,
	"quantity" integer DEFAULT 0 NOT NULL,
	"min_stock" integer DEFAULT 0 NOT NULL,
	"unit_price" numeric(14, 2) DEFAULT '0' NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"updated_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	CONSTRAINT "store_inventory_quantity_ck" CHECK ("store_inventory"."quantity" >= 0),
	CONSTRAINT "store_inventory_min_stock_ck" CHECK ("store_inventory"."min_stock" >= 0),
	CONSTRAINT "store_inventory_unit_price_ck" CHECK ("store_inventory"."unit_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "store_requisitions" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"material_id" text NOT NULL,
	"building_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requested_by" text NOT NULL,
	"approved_by" text,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"updated_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	CONSTRAINT "store_requisitions_quantity_ck" CHECK ("store_requisitions"."quantity" > 0),
	CONSTRAINT "store_requisitions_status_ck" CHECK ("store_requisitions"."status" in ('pending','approved','issued'))
);
--> statement-breakpoint
CREATE TABLE "store_suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"name" text NOT NULL,
	"contact" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "store_transactions" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"type" text NOT NULL,
	"material_id" text NOT NULL,
	"building_id" text,
	"supplier_id" text,
	"requisition_id" text,
	"quantity" integer NOT NULL,
	"unit_cost" double precision,
	"user_email" text NOT NULL,
	"reference" text NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	CONSTRAINT "store_transactions_quantity_ck" CHECK ("store_transactions"."quantity" > 0),
	CONSTRAINT "store_transactions_type_ck" CHECK ("store_transactions"."type" in ('receipt','issue'))
);
--> statement-breakpoint
CREATE TABLE "store_users" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"source" text DEFAULT 'member' NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	CONSTRAINT "store_users_role_ck" CHECK ("store_users"."role" in ('admin','storekeeper','site_manager','viewer')),
	CONSTRAINT "store_users_source_ck" CHECK ("store_users"."source" in ('member','seed'))
);
--> statement-breakpoint
ALTER TABLE "store_requisitions" ADD CONSTRAINT "store_requisitions_material_id_store_inventory_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."store_inventory"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_requisitions" ADD CONSTRAINT "store_requisitions_building_id_store_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."store_buildings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_transactions" ADD CONSTRAINT "store_transactions_material_id_store_inventory_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."store_inventory"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_transactions" ADD CONSTRAINT "store_transactions_building_id_store_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."store_buildings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_transactions" ADD CONSTRAINT "store_transactions_supplier_id_store_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."store_suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_transactions" ADD CONSTRAINT "store_transactions_requisition_id_store_requisitions_id_fk" FOREIGN KEY ("requisition_id") REFERENCES "public"."store_requisitions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "store_buildings_org_idx" ON "store_buildings" USING btree ("org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "store_inventory_org_sku_uq" ON "store_inventory" USING btree ("org_id","sku");--> statement-breakpoint
CREATE INDEX "store_requisitions_org_idx" ON "store_requisitions" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "store_suppliers_org_idx" ON "store_suppliers" USING btree ("org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "store_transactions_org_reference_uq" ON "store_transactions" USING btree ("org_id","reference");--> statement-breakpoint
CREATE INDEX "store_transactions_org_created_idx" ON "store_transactions" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "store_users_org_email_uq" ON "store_users" USING btree ("org_id","email");
--> statement-breakpoint
-- Seed data (shared estate scope 'asokoro-estate'). Idempotent. Seed users are display-only history and never grant access.
INSERT INTO "store_suppliers" ("id","org_id","name","contact","phone","email","created_at") VALUES
('sup-dangote','asokoro-estate','Dangote Cement Distributors','Musa Ibrahim','+234 803 555 0101','sales@dangote-dist.example','2025-01-10T09:00:00.000Z'),
('sup-bua','asokoro-estate','BUA Steel & Rods Ltd','Chioma Eze','+234 805 555 0142','orders@buasteel.example','2025-01-10T09:05:00.000Z'),
('sup-abuja-agg','asokoro-estate','Abuja Aggregates & Sand','Yakubu Danjuma','+234 809 555 0177','info@abujaaggregates.example','2025-01-10T09:10:00.000Z'),
('sup-gaga','asokoro-estate','Gaga Electrical & Plumbing Supplies','Ngozi Okafor','+234 802 555 0188','supply@gagaep.example','2025-01-10T09:15:00.000Z')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "store_buildings" ("id","org_id","name","location","status","created_at") VALUES
('bld-a','asokoro-estate','Block A - Residential Apartments','Asokoro Estate, Plot 12','active','2025-01-05T08:00:00.000Z'),
('bld-b','asokoro-estate','Block B - Duplex Terraces','Asokoro Estate, Plot 18','active','2025-01-05T08:05:00.000Z'),
('bld-club','asokoro-estate','Estate Clubhouse','Asokoro Estate, Central Park','planning','2025-01-05T08:10:00.000Z'),
('bld-gate','asokoro-estate','Main Gatehouse','Asokoro Estate, Entrance Road','completed','2025-01-05T08:15:00.000Z')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "store_inventory" ("id","org_id","name","sku","category","unit","quantity","min_stock","unit_price","created_at","updated_at") VALUES
('inv-cement','asokoro-estate','Portland Cement 50kg','CEM-050','Cement','bags',420,200,9500.00,'2025-01-12T09:00:00.000Z','2025-02-03T10:00:00.000Z'),
('inv-rod12','asokoro-estate','Iron Rod 12mm','STL-012','Steel','lengths',180,100,8200.00,'2025-01-12T09:05:00.000Z','2025-02-03T10:05:00.000Z'),
('inv-rod16','asokoro-estate','Iron Rod 16mm','STL-016','Steel','lengths',60,80,14500.00,'2025-01-12T09:10:00.000Z','2025-02-03T10:10:00.000Z'),
('inv-sand','asokoro-estate','Sharp Sand','AGG-SND','Aggregates','tonnes',35,20,28000.00,'2025-01-12T09:15:00.000Z','2025-02-03T10:15:00.000Z'),
('inv-granite','asokoro-estate','Granite 3/4 inch','AGG-GRN','Aggregates','tonnes',18,20,42000.00,'2025-01-12T09:20:00.000Z','2025-02-03T10:20:00.000Z'),
('inv-blocks','asokoro-estate','Sandcrete Block 9 inch','BLK-009','Blocks','pcs',2400,1000,650.00,'2025-01-12T09:25:00.000Z','2025-02-03T10:25:00.000Z'),
('inv-cable','asokoro-estate','Electrical Cable 2.5mm (100m)','ELE-C25','Electrical','rolls',24,10,38000.00,'2025-01-12T09:30:00.000Z','2025-02-03T10:30:00.000Z'),
('inv-pvc','asokoro-estate','PVC Pipe 4 inch','PLB-P04','Plumbing','lengths',75,40,6800.00,'2025-01-12T09:35:00.000Z','2025-02-03T10:35:00.000Z'),
('inv-paint','asokoro-estate','Emulsion Paint 20L','PNT-E20','Finishing','buckets',32,15,41000.00,'2025-01-12T09:40:00.000Z','2025-02-03T10:40:00.000Z'),
('inv-tiles','asokoro-estate','Floor Tiles 60x60 (carton)','TIL-660','Finishing','cartons',150,60,18500.00,'2025-01-12T09:45:00.000Z','2025-02-03T10:45:00.000Z')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "store_users" ("id","org_id","email","role","source","created_at") VALUES
('usr-seed-admin','asokoro-estate','estate.admin@asokoro-estate.example','admin','seed','2025-01-02T08:00:00.000Z'),
('usr-seed-keeper','asokoro-estate','storekeeper@asokoro-estate.example','storekeeper','seed','2025-01-02T08:05:00.000Z'),
('usr-seed-site','asokoro-estate','site.manager@asokoro-estate.example','site_manager','seed','2025-01-02T08:10:00.000Z')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "store_requisitions" ("id","org_id","material_id","building_id","quantity","status","requested_by","approved_by","created_at","updated_at") VALUES
('req-1001','asokoro-estate','inv-cement','bld-a',100,'issued','site.manager@asokoro-estate.example','estate.admin@asokoro-estate.example','2025-02-01T08:30:00.000Z','2025-02-01T14:00:00.000Z'),
('req-1002','asokoro-estate','inv-rod16','bld-b',40,'approved','site.manager@asokoro-estate.example','estate.admin@asokoro-estate.example','2025-02-04T09:00:00.000Z','2025-02-04T11:00:00.000Z'),
('req-1003','asokoro-estate','inv-granite','bld-a',15,'pending','site.manager@asokoro-estate.example',NULL,'2025-02-05T07:45:00.000Z','2025-02-05T07:45:00.000Z'),
('req-1004','asokoro-estate','inv-paint','bld-club',12,'pending','site.manager@asokoro-estate.example',NULL,'2025-02-05T10:15:00.000Z','2025-02-05T10:15:00.000Z')
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "store_transactions" ("id","org_id","type","material_id","building_id","supplier_id","requisition_id","quantity","unit_cost","user_email","reference","created_at") VALUES
('txn-1','asokoro-estate','receipt','inv-cement',NULL,'sup-dangote',NULL,500,9300,'storekeeper@asokoro-estate.example','RCV-2025-0001','2025-01-20T10:00:00.000Z'),
('txn-2','asokoro-estate','receipt','inv-rod12',NULL,'sup-bua',NULL,200,8000,'storekeeper@asokoro-estate.example','RCV-2025-0002','2025-01-22T11:30:00.000Z'),
('txn-3','asokoro-estate','receipt','inv-sand',NULL,'sup-abuja-agg',NULL,40,27000,'storekeeper@asokoro-estate.example','RCV-2025-0003','2025-01-25T09:15:00.000Z'),
('txn-4','asokoro-estate','issue','inv-cement','bld-a',NULL,'req-1001',100,NULL,'storekeeper@asokoro-estate.example','ISS-2025-0001','2025-02-01T14:00:00.000Z'),
('txn-5','asokoro-estate','issue','inv-rod12','bld-b',NULL,NULL,20,NULL,'storekeeper@asokoro-estate.example','ISS-2025-0002','2025-02-02T09:40:00.000Z'),
('txn-6','asokoro-estate','receipt','inv-tiles',NULL,'sup-gaga',NULL,150,18000,'storekeeper@asokoro-estate.example','RCV-2025-0004','2025-02-03T10:45:00.000Z')
ON CONFLICT DO NOTHING;
