import { randomUUID } from "node:crypto";
import type { ServerResponse } from "node:http";
import bcrypt from "bcryptjs";
import type { PoolClient } from "pg";
import type { ResetDatabaseResponse } from "@repo/api-contract";
import { isDatabaseConfigured, withTransaction } from "../../database.js";
import { sendJson } from "../auth/auth.js";

const demoAccounts = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    name: "SupplySync Admin",
    email: "admin@supply-sync.local",
    role: "Admin",
    password: "DemoAdmin!2026",
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    name: "Maya Sharma",
    email: "manager@supply-sync.local",
    role: "Manager",
    password: "DemoManager!2026",
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    name: "Ravi Patel",
    email: "staff@supply-sync.local",
    role: "Warehouse Staff",
    password: "DemoStaff!2026",
  },
] as const;

const demoProducts = [
  ["A4 Paper Ream", "PAP-A4-500", "ream", 18, 60, "Evergreen Office", 5.2],
  ["Thermal Labels", "LBL-THERM-100", "roll", 12, 45, "LabelWorks", 8.75],
  ["Shipping Carton Small", "BOX-SM-25", "box", 20, 80, "PackRight", 1.4],
  ["Shipping Carton Large", "BOX-LG-25", "box", 15, 60, "PackRight", 2.6],
  ["Packing Tape", "TAPE-CLR-48", "roll", 16, 50, "WrapSource", 2.15],
  ["Bubble Wrap", "WRAP-BUB-10", "roll", 8, 32, "WrapSource", 12.5],
  ["Ink Cartridge Black", "INK-BLK-XL", "piece", 10, 36, "OfficeTech", 24.9],
  ["Ink Cartridge Cyan", "INK-CYN-XL", "piece", 8, 30, "OfficeTech", 24.9],
  ["Barcode Scanner", "SCAN-USB-01", "piece", 4, 16, "PointOne", 48],
  ["Thermal Printer", "PRN-THERM-02", "piece", 3, 12, "PointOne", 129],
  ["Shipping Mailer", "MAIL-POLY-M", "piece", 25, 100, "PackRight", 0.62],
  ["Pallet Stretch Film", "FILM-STRETCH", "roll", 6, 24, "WrapSource", 17.8],
] as const;

type DbValue = string | number | boolean | Date | null;

async function insertRows(
  client: PoolClient,
  table: string,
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
     values ${placeholders.join(", ")}`,
    values,
  );
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function seedDemoDatabase(): Promise<ResetDatabaseResponse> {
  const passwordHashes = await Promise.all(
    demoAccounts.map((account) => bcrypt.hash(account.password, 12)),
  );

  return withTransaction(async (client) => {
    const accountIds: string[] = [];
    for (const [index, account] of demoAccounts.entries()) {
      const result = await client.query<{ id: string }>(
        `insert into public.users (id, name, email, role, password_hash)
         values ($1, $2, $3, $4, $5)
         on conflict (email) do update
           set name = excluded.name,
               role = excluded.role,
               password_hash = excluded.password_hash
         returning id`,
        [
          account.id,
          account.name,
          account.email,
          account.role,
          passwordHashes[index],
        ],
      );
      accountIds.push(String(result.rows[0]?.id));
    }

    await client.query("delete from public.delivery_shortfalls");
    await client.query("delete from public.orders");
    await client.query("delete from public.stock_movements");
    await client.query("delete from public.products");

    const productIds = demoProducts.map(
      (_, index) =>
        `20000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    );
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
      demoProducts.map((product, index) => [productIds[index]!, ...product]),
    );

    const movements: DbValue[][] = [];
    for (const [productIndex, product] of demoProducts.entries()) {
      let stock = 70 + productIndex * 5;
      const productId = productIds[productIndex]!;
      movements.push([
        randomUUID(),
        productId,
        stock,
        "IN",
        accountIds[1]!,
        "Opening stock",
        daysAgo(60),
      ]);

      for (let day = 59; day >= 0; day -= 1) {
        const quantity = 1 + ((day + productIndex * 3) % 4);
        const movementType =
          (day + productIndex) % 5 === 0 || stock <= quantity ? "IN" : "OUT";
        if (movementType === "IN") {
          stock += quantity;
        } else {
          stock -= quantity;
        }
        movements.push([
          randomUUID(),
          productId,
          quantity,
          movementType,
          day % 2 === 0 ? accountIds[2]! : accountIds[1]!,
          movementType === "IN" ? "Supplier delivery" : "Customer order",
          daysAgo(day),
        ]);
      }

      if (productIndex === 0) {
        const lowStock = product[3] - 1;
        movements.push([
          randomUUID(),
          productId,
          lowStock - stock,
          "ADJUSTMENT",
          accountIds[1]!,
          "Demo seed: near reorder point",
          new Date(),
        ]);
      }
    }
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
      movements,
    );

    const orderSeeds = [
      { product: 0, quantity: 42, received: 0, status: "Pending", days: 0 },
      { product: 1, quantity: 30, received: 0, status: "Pending", days: 1 },
      { product: 2, quantity: 60, received: 0, status: "Approved", days: 3 },
      { product: 3, quantity: 40, received: 0, status: "Ordered", days: 5 },
      { product: 4, quantity: 35, received: 35, status: "Received", days: 12 },
      {
        product: 5,
        quantity: 24,
        received: 16,
        status: "Partially Received",
        days: 8,
      },
      { product: 6, quantity: 20, received: 0, status: "Rejected", days: 15 },
    ] as const;
    const orderIds = orderSeeds.map(() => randomUUID());
    const orderValues: DbValue[][] = orderSeeds.map((order, index) => {
      const product = demoProducts[order.product]!;
      const createdAt = daysAgo(order.days);
      return [
        orderIds[index]!,
        productIds[order.product]!,
        order.quantity,
        order.received,
        product[6],
        product[5],
        order.status,
        false,
        accountIds[2]!,
        order.status === "Approved" || order.status === "Ordered"
          ? accountIds[1]!
          : null,
        order.status === "Rejected" ? "Supplier pricing needs review." : null,
        createdAt,
        createdAt,
        order.status === "Ordered" ? createdAt : null,
        order.status === "Received" ? createdAt : null,
      ];
    });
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
        "rejection_note",
        "created_at",
        "updated_at",
        "ordered_at",
        "received_at",
      ],
      orderValues,
    );

    const shortfallOrder = orderSeeds.findIndex(
      (order) => order.status === "Partially Received",
    );
    if (shortfallOrder >= 0) {
      const order = orderSeeds[shortfallOrder]!;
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
            randomUUID(),
            orderIds[shortfallOrder]!,
            productIds[order.product]!,
            order.quantity,
            order.received,
            order.quantity - order.received,
            daysAgo(order.days),
          ],
        ],
      );
    }

    return {
      reset: true,
      seeded_products: demoProducts.length,
      seeded_users: demoAccounts.length,
      seeded_movements: movements.length,
    };
  });
}

export async function handleResetDemoDatabase(
  response: ServerResponse,
): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    sendJson(response, 403, {
      code: "operation_disabled",
      message: "Demo database reset is disabled in production.",
    });
    return;
  }
  if (!isDatabaseConfigured()) {
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Administration service is temporarily unavailable.",
    });
    return;
  }

  try {
    sendJson(response, 200, await seedDemoDatabase());
  } catch (error) {
    console.error("Demo database reset failed.", error);
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Demo database reset could not be completed.",
    });
  }
}
