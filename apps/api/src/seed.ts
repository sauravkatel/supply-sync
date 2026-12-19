import { resolve } from "node:path";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import type { PoolClient } from "pg";
import { isDatabaseConfigured, withTransaction } from "./database.js";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

const demoAccounts = [
  {
    id: "40000000-0000-4000-8000-000000000001",
    name: "Seed Demo Admin",
    email: "seed-admin@supply-sync.local",
    role: "Admin",
    password: "DemoSeedAdmin!2026",
  },
  {
    id: "40000000-0000-4000-8000-000000000002",
    name: "Seed Demo Manager",
    email: "seed-manager@supply-sync.local",
    role: "Manager",
    password: "DemoSeedManager!2026",
  },
  {
    id: "40000000-0000-4000-8000-000000000003",
    name: "Seed Demo Staff",
    email: "seed-staff@supply-sync.local",
    role: "Warehouse Staff",
    password: "DemoSeedStaff!2026",
  },
] as const;

const demoProducts = [
  {
    id: "50000000-0000-4000-8000-000000000001",
    name: "A4 Copy Paper",
    sku: "SEED-PAPER-A4",
    unit: "ream",
    minimumStock: 10,
    targetStock: 40,
    supplierName: "Demo Office Supplies",
    unitCost: 6.25,
  },
  {
    id: "50000000-0000-4000-8000-000000000002",
    name: "Packing Tape",
    sku: "SEED-PACK-TAPE",
    unit: "roll",
    minimumStock: 8,
    targetStock: 30,
    supplierName: "Demo Packaging Co.",
    unitCost: 2.4,
  },
  {
    id: "50000000-0000-4000-8000-000000000003",
    name: "Shipping Carton",
    sku: "SEED-SHIP-CARTON",
    unit: "box",
    minimumStock: 15,
    targetStock: 60,
    supplierName: "Demo Packaging Co.",
    unitCost: 1.8,
  },
] as const;

type DbValue = string | number | boolean | Date | null;
type SeedTable =
  "products" | "stock_movements" | "orders" | "delivery_shortfalls";

async function insertRows(
  client: PoolClient,
  table: SeedTable,
  columns: readonly string[],
  rows: readonly (readonly DbValue[])[],
): Promise<void> {
  if (rows.length === 0) return;
  const values = rows.flat();
  const placeholders = rows.map((row, rowIndex) => {
    const first = rowIndex * columns.length;
    return `(${columns.map((_, columnIndex) => `$${first + columnIndex + 1}`).join(", ")})`;
  });
  await client.query(
    `insert into public.${table} (${columns.join(", ")})
     values ${placeholders.join(", ")}
     on conflict do nothing`,
    values,
  );
}

async function seed(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seeding is disabled in production.");
  }
  if (!isDatabaseConfigured()) {
    throw new Error("SUPABASE_DB_URL or POSTGRES_URL is not configured.");
  }

  const passwordHashes = await Promise.all(
    demoAccounts.map((account) => bcrypt.hash(account.password, 12)),
  );

  await withTransaction(async (client) => {
    for (const [index, account] of demoAccounts.entries()) {
      await client.query(
        `insert into public.users (id, name, email, role, password_hash)
         values ($1, $2, $3, $4, $5)
         on conflict (email) do nothing`,
        [
          account.id,
          account.name,
          account.email,
          account.role,
          passwordHashes[index]!,
        ],
      );
    }

    const userResult = await client.query<{ id: string; email: string }>(
      `select id, email
         from public.users
        where email = any($1::text[])`,
      [demoAccounts.map((account) => account.email)],
    );
    const userIds = new Map(userResult.rows.map((row) => [row.email, row.id]));
    const adminId = userIds.get(demoAccounts[0].email);
    const managerId = userIds.get(demoAccounts[1].email);
    const staffId = userIds.get(demoAccounts[2].email);
    if (!adminId || !managerId || !staffId) {
      throw new Error("Could not resolve the demo account IDs.");
    }

    await insertRows(
      client,
      "products",
      [
        "id",
        "name",
        "sku",
        "unit",
        "minimum_stock",
        "target_stock",
        "supplier_name",
        "unit_cost",
      ],
      demoProducts.map((product) => [
        product.id,
        product.name,
        product.sku,
        product.unit,
        product.minimumStock,
        product.targetStock,
        product.supplierName,
        product.unitCost,
      ]),
    );

    const productResult = await client.query<{ id: string; sku: string }>(
      `select id, sku
         from public.products
        where sku = any($1::text[])`,
      [demoProducts.map((product) => product.sku)],
    );
    const productIds = new Map(
      productResult.rows.map((row) => [row.sku, row.id]),
    );
    const paperId = productIds.get(demoProducts[0].sku);
    const tapeId = productIds.get(demoProducts[1].sku);
    const cartonId = productIds.get(demoProducts[2].sku);
    if (!paperId || !tapeId || !cartonId) {
      throw new Error("Could not resolve the demo product IDs.");
    }

    const seededAt = new Date();
    await insertRows(
      client,
      "stock_movements",
      [
        "id",
        "product_id",
        "quantity",
        "movement_type",
        "user_id",
        "note",
        "timestamp",
      ],
      [
        [
          "60000000-0000-4000-8000-000000000001",
          paperId,
          36,
          "IN",
          managerId,
          "Seed opening stock",
          seededAt,
        ],
        [
          "60000000-0000-4000-8000-000000000002",
          paperId,
          4,
          "OUT",
          staffId,
          "Seed sample issue",
          seededAt,
        ],
        [
          "60000000-0000-4000-8000-000000000003",
          tapeId,
          22,
          "IN",
          managerId,
          "Seed opening stock",
          seededAt,
        ],
        [
          "60000000-0000-4000-8000-000000000004",
          cartonId,
          12,
          "IN",
          managerId,
          "Seed opening stock",
          seededAt,
        ],
      ],
    );

    const pendingOrderId = "70000000-0000-4000-8000-000000000001";
    const shortfallOrderId = "70000000-0000-4000-8000-000000000002";
    await insertRows(
      client,
      "orders",
      [
        "id",
        "product_id",
        "quantity",
        "received_quantity",
        "unit_cost",
        "supplier_name",
        "status",
        "is_automatic",
        "created_by",
        "approved_by",
        "created_at",
        "updated_at",
      ],
      [
        [
          pendingOrderId,
          cartonId,
          48,
          0,
          demoProducts[2].unitCost,
          demoProducts[2].supplierName,
          "Pending",
          false,
          staffId,
          null,
          seededAt,
          seededAt,
        ],
        [
          shortfallOrderId,
          tapeId,
          20,
          16,
          demoProducts[1].unitCost,
          demoProducts[1].supplierName,
          "Partially Received",
          false,
          staffId,
          managerId,
          seededAt,
          seededAt,
        ],
      ],
    );

    await insertRows(
      client,
      "delivery_shortfalls",
      [
        "id",
        "order_id",
        "product_id",
        "ordered_quantity",
        "received_quantity",
        "shortfall_quantity",
        "recorded_at",
      ],
      [
        [
          "80000000-0000-4000-8000-000000000001",
          shortfallOrderId,
          tapeId,
          20,
          16,
          4,
          seededAt,
        ],
      ],
    );
  });

  console.info("Demo data seeded. Existing records were left unchanged.");
}

void seed().catch((error: unknown) => {
  console.error("Demo data seeding failed.", error);
  process.exitCode = 1;
});
