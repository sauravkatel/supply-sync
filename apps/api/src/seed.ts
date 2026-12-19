import { resolve } from "node:path";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import type { PoolClient } from "pg";
import { isDatabaseConfigured, withTransaction } from "./database.js";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

const testAccount = {
  id: "41000000-0000-4000-8000-000000000001",
  name: "test-001",
  email: "test-001@supply-sync.local",
  role: "Admin",
  password: "TestUser001!2026",
} as const;

const demoProducts = [
  {
    id: "51000000-0000-4000-8000-000000000001",
    name: "Whole Wheat Flour",
    sku: "FLR-WW-50KG",
    unit: "50 kg bag",
    minimumStock: 30,
    targetStock: 120,
    supplierName: "Himalaya Grain Cooperative",
    unitCost: 2450,
    openingStock: 80,
    dispatches: [
      [10, 55, "SO-TEST001-1042"],
      [9, 47, "SO-TEST001-1058"],
      [8, 39, "SO-TEST001-1074"],
      [11, 31, "SO-TEST001-1090"],
      [10, 23, "SO-TEST001-1106"],
      [9, 15, "SO-TEST001-1122"],
      [8, 7, "SO-TEST001-1138"],
    ],
    receipts: [
      [50, 42, "PO-TEST001-0201"],
      [40, 19, "PO-TEST001-0216"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000002",
    name: "Fine White Sugar",
    sku: "SUG-FW-25KG",
    unit: "25 kg bag",
    minimumStock: 24,
    targetStock: 100,
    supplierName: "Koshi Agro Mills",
    unitCost: 3180,
    openingStock: 80,
    dispatches: [
      [6, 54, "SO-TEST001-1044"],
      [8, 46, "SO-TEST001-1060"],
      [7, 38, "SO-TEST001-1076"],
      [9, 30, "SO-TEST001-1092"],
      [8, 22, "SO-TEST001-1108"],
      [8, 14, "SO-TEST001-1124"],
      [7, 6, "SO-TEST001-1140"],
      [6, 2, "SO-TEST001-1148"],
    ],
    receipts: [
      [35, 40, "PO-TEST001-0203"],
      [25, 18, "PO-TEST001-0218"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000003",
    name: "Refined Soybean Oil",
    sku: "OIL-SB-20L",
    unit: "20 L drum",
    minimumStock: 15,
    targetStock: 60,
    supplierName: "Everest Edible Oils",
    unitCost: 4860,
    openingStock: 36,
    dispatches: [
      [3, 53, "SO-TEST001-1046"],
      [4, 45, "SO-TEST001-1062"],
      [3, 37, "SO-TEST001-1078"],
      [5, 29, "SO-TEST001-1094"],
      [4, 21, "SO-TEST001-1110"],
      [3, 13, "SO-TEST001-1126"],
      [4, 5, "SO-TEST001-1142"],
      [3, 1, "SO-TEST001-1150"],
    ],
    receipts: [
      [18, 35, "PO-TEST001-0205"],
      [15, 16, "PO-TEST001-0220"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000004",
    name: "Iodized Table Salt",
    sku: "SLT-IOD-25KG",
    unit: "25 kg bag",
    minimumStock: 18,
    targetStock: 72,
    supplierName: "Himal Salt Industries",
    unitCost: 920,
    openingStock: 72,
    dispatches: [
      [4, 52, "SO-TEST001-1048"],
      [5, 44, "SO-TEST001-1064"],
      [4, 36, "SO-TEST001-1080"],
      [6, 28, "SO-TEST001-1096"],
      [4, 20, "SO-TEST001-1112"],
      [5, 12, "SO-TEST001-1128"],
      [4, 4, "SO-TEST001-1144"],
      [4, 1, "SO-TEST001-1152"],
    ],
    receipts: [
      [20, 34, "PO-TEST001-0207"],
      [18, 15, "PO-TEST001-0222"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000005",
    name: "Food-Grade Packaging Film",
    sku: "PKG-FLM-500M",
    unit: "500 m roll",
    minimumStock: 18,
    targetStock: 80,
    supplierName: "Packwell Industries",
    unitCost: 1875,
    openingStock: 80,
    dispatches: [
      [7, 51, "SO-TEST001-1050"],
      [9, 43, "SO-TEST001-1066"],
      [8, 35, "SO-TEST001-1082"],
      [7, 27, "SO-TEST001-1098"],
      [10, 19, "SO-TEST001-1114"],
      [8, 11, "SO-TEST001-1130"],
      [9, 3, "SO-TEST001-1146"],
    ],
    receipts: [
      [30, 33, "PO-TEST001-0209"],
      [24, 14, "PO-TEST001-0224"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000006",
    name: "Corrugated Shipping Carton",
    sku: "CTN-5PLY-L",
    unit: "bundle of 25",
    minimumStock: 40,
    targetStock: 160,
    supplierName: "Terai Carton Works",
    unitCost: 1625,
    openingStock: 160,
    dispatches: [
      [18, 50, "SO-TEST001-1052"],
      [22, 42, "SO-TEST001-1068"],
      [20, 34, "SO-TEST001-1084"],
      [19, 26, "SO-TEST001-1100"],
      [24, 18, "SO-TEST001-1116"],
      [21, 10, "SO-TEST001-1132"],
      [18, 2, "SO-TEST001-1149"],
    ],
    receipts: [
      [50, 32, "PO-TEST001-0211"],
      [80, 16, "PO-TEST001-0226"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000007",
    name: "Double-Acting Baking Powder",
    sku: "BKP-DA-5KG",
    unit: "5 kg tub",
    minimumStock: 8,
    targetStock: 32,
    supplierName: "Koshi Agro Mills",
    unitCost: 1960,
    openingStock: 32,
    dispatches: [
      [3, 49, "SO-TEST001-1054"],
      [4, 41, "SO-TEST001-1070"],
      [3, 33, "SO-TEST001-1086"],
      [2, 25, "SO-TEST001-1102"],
      [4, 17, "SO-TEST001-1118"],
      [3, 9, "SO-TEST001-1134"],
      [4, 1, "SO-TEST001-1154"],
    ],
    receipts: [
      [12, 31, "PO-TEST001-0213"],
      [8, 12, "PO-TEST001-0228"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000008",
    name: "Full-Cream Milk Powder",
    sku: "MLK-FC-25KG",
    unit: "25 kg bag",
    minimumStock: 8,
    targetStock: 32,
    supplierName: "Dhankuta Dairy Supply",
    unitCost: 14650,
    openingStock: 32,
    dispatches: [
      [5, 48, "SO-TEST001-1056"],
      [4, 40, "SO-TEST001-1072"],
      [5, 32, "SO-TEST001-1088"],
      [4, 24, "SO-TEST001-1104"],
      [6, 16, "SO-TEST001-1120"],
      [5, 8, "SO-TEST001-1136"],
      [4, 2, "SO-TEST001-1156"],
    ],
    receipts: [
      [18, 7, "PO-TEST001-0230"],
      [16, 29, "PO-TEST001-0215"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000009",
    name: "Natural Cocoa Powder",
    sku: "COC-NAT-10KG",
    unit: "10 kg bag",
    minimumStock: 6,
    targetStock: 24,
    supplierName: "Himalayan Food Ingredients",
    unitCost: 9850,
    openingStock: 24,
    dispatches: [
      [4, 47, "SO-TEST001-1059"],
      [3, 39, "SO-TEST001-1075"],
      [3, 31, "SO-TEST001-1091"],
      [4, 23, "SO-TEST001-1107"],
      [3, 15, "SO-TEST001-1123"],
      [4, 7, "SO-TEST001-1139"],
      [3, 1, "SO-TEST001-1158"],
    ],
    receipts: [
      [12, 28, "PO-TEST001-0217"],
      [10, 13, "PO-TEST001-0232"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000010",
    name: "Pure Vanilla Essence",
    sku: "VAN-PU-1L",
    unit: "1 L bottle",
    minimumStock: 6,
    targetStock: 24,
    supplierName: "Himalayan Food Ingredients",
    unitCost: 3350,
    openingStock: 24,
    dispatches: [
      [4, 46, "SO-TEST001-1061"],
      [3, 38, "SO-TEST001-1077"],
      [4, 30, "SO-TEST001-1093"],
      [3, 22, "SO-TEST001-1109"],
      [4, 14, "SO-TEST001-1125"],
      [3, 6, "SO-TEST001-1141"],
      [4, 1, "SO-TEST001-1160"],
    ],
    receipts: [
      [10, 27, "PO-TEST001-0219"],
      [8, 12, "PO-TEST001-0234"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000011",
    name: "Direct-Thermal Shipping Labels",
    sku: "LBL-DT-100X150",
    unit: "500-label roll",
    minimumStock: 20,
    targetStock: 80,
    supplierName: "LabelWorks Nepal",
    unitCost: 1120,
    openingStock: 60,
    dispatches: [
      [12, 45, "SO-TEST001-1063"],
      [10, 39, "SO-TEST001-1079"],
      [15, 33, "SO-TEST001-1095"],
      [14, 27, "SO-TEST001-1111"],
      [12, 21, "SO-TEST001-1127"],
      [13, 15, "SO-TEST001-1143"],
      [11, 9, "SO-TEST001-1155"],
      [12, 3, "SO-TEST001-1162"],
    ],
    receipts: [
      [40, 35, "PO-TEST001-0221"],
      [17, 17, "PO-TEST001-0236"],
    ],
  },
  {
    id: "51000000-0000-4000-8000-000000000012",
    name: "Pallet Stretch Film",
    sku: "FILM-ST-20MIC",
    unit: "20-micron roll",
    minimumStock: 10,
    targetStock: 40,
    supplierName: "Packwell Industries",
    unitCost: 725,
    openingStock: 40,
    dispatches: [
      [7, 44, "SO-TEST001-1065"],
      [6, 36, "SO-TEST001-1081"],
      [7, 28, "SO-TEST001-1097"],
      [8, 20, "SO-TEST001-1113"],
      [6, 12, "SO-TEST001-1129"],
      [7, 4, "SO-TEST001-1145"],
      [6, 1, "SO-TEST001-1164"],
    ],
    receipts: [
      [24, 26, "PO-TEST001-0223"],
      [18, 11, "PO-TEST001-0238"],
    ],
  },
] as const;

const demoOrders = [
  {
    sku: "FLR-WW-50KG",
    quantity: 40,
    receivedQuantity: 0,
    status: "Pending",
    isAutomatic: false,
    createdDaysAgo: 1,
  },
  {
    sku: "SUG-FW-25KG",
    quantity: 25,
    receivedQuantity: 0,
    status: "Approved",
    isAutomatic: false,
    createdDaysAgo: 4,
    approvedDaysAgo: 3,
  },
  {
    sku: "OIL-SB-20L",
    quantity: 18,
    receivedQuantity: 0,
    status: "Ordered",
    isAutomatic: false,
    createdDaysAgo: 9,
    approvedDaysAgo: 8,
    orderedDaysAgo: 7,
  },
  {
    sku: "CTN-5PLY-L",
    quantity: 80,
    receivedQuantity: 80,
    status: "Received",
    isAutomatic: false,
    createdDaysAgo: 22,
    approvedDaysAgo: 21,
    orderedDaysAgo: 19,
    receivedDaysAgo: 16,
  },
  {
    sku: "MLK-FC-25KG",
    quantity: 24,
    receivedQuantity: 18,
    status: "Partially Received",
    isAutomatic: false,
    createdDaysAgo: 11,
    approvedDaysAgo: 10,
    orderedDaysAgo: 9,
    receivedDaysAgo: 7,
  },
  {
    sku: "PKG-FLM-500M",
    quantity: 30,
    receivedQuantity: 0,
    status: "Rejected",
    isAutomatic: false,
    createdDaysAgo: 14,
    rejectionNote: "Quoted price exceeded the approved supplier rate.",
  },
  {
    sku: "LBL-DT-100X150",
    quantity: 60,
    receivedQuantity: 0,
    status: "Pending",
    isAutomatic: true,
    createdDaysAgo: 0,
  },
] as const;

type DbValue = string | number | boolean | Date | null;
type SeedTable =
  "products" | "stock_movements" | "orders" | "delivery_shortfalls";

interface MovementSeed {
  productId: string;
  quantity: number;
  movementType: "IN" | "OUT";
  note: string;
  timestamp: Date;
}

function seedId(namespace: string, index: number): string {
  return `${namespace}-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

function daysAgo(days: number, hour = 10, minute = 0): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  date.setUTCHours(hour, minute, 0, 0);
  return date;
}

async function insertRows(
  client: PoolClient,
  table: SeedTable,
  columns: readonly string[],
  rows: readonly (readonly DbValue[])[],
): Promise<void> {
  if (rows.length === 0) return;
  const values = rows.flat();
  const placeholders = rows.map((_, rowIndex) => {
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

  const passwordHash = await bcrypt.hash(testAccount.password, 12);

  await withTransaction(async (client) => {
    await client.query(
      `insert into public.users (id, name, email, role, password_hash)
       values ($1, $2, $3, $4, $5)
       on conflict (email) do nothing`,
      [
        testAccount.id,
        testAccount.name,
        testAccount.email,
        testAccount.role,
        passwordHash,
      ],
    );

    const userResult = await client.query<{ id: string }>(
      `select id
         from public.users
        where email = $1`,
      [testAccount.email],
    );
    const testUserId = userResult.rows[0]?.id;
    if (!testUserId) {
      throw new Error("Could not resolve the test-001 account ID.");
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
    if (productIds.size !== demoProducts.length) {
      throw new Error("Could not resolve all test product IDs.");
    }

    const movements: MovementSeed[] = [];
    for (const product of demoProducts) {
      const productId = productIds.get(product.sku)!;
      movements.push({
        productId,
        quantity: product.openingStock,
        movementType: "IN",
        note: "Opening balance from warehouse stock take",
        timestamp: daysAgo(60, 8, 30),
      });
      for (const [
        index,
        [quantity, age, reference],
      ] of product.dispatches.entries()) {
        movements.push({
          productId,
          quantity,
          movementType: "OUT",
          note: `Customer dispatch · ${reference}`,
          timestamp: daysAgo(age, 10 + (index % 4), 15),
        });
      }
      for (const [
        index,
        [quantity, age, reference],
      ] of product.receipts.entries()) {
        movements.push({
          productId,
          quantity,
          movementType: "IN",
          note: `Supplier delivery · ${reference}`,
          timestamp: daysAgo(age, 13 + (index % 3), 30),
        });
      }
    }
    movements.sort(
      (left, right) => left.timestamp.getTime() - right.timestamp.getTime(),
    );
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
      movements.map((movement, index) => [
        seedId("61000000", index + 1),
        movement.productId,
        movement.quantity,
        movement.movementType,
        testUserId,
        movement.note,
        movement.timestamp,
      ]),
    );

    const orderIds: string[] = [];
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
      demoOrders.map((order, index) => {
        const product = demoProducts.find((item) => item.sku === order.sku);
        const productId = productIds.get(order.sku);
        if (!product || !productId) {
          throw new Error(`Could not resolve product for ${order.sku}.`);
        }
        const createdAt = daysAgo(order.createdDaysAgo, 9, 15);
        const approvedAt =
          "approvedDaysAgo" in order
            ? daysAgo(order.approvedDaysAgo, 11, 0)
            : null;
        const orderedAt =
          "orderedDaysAgo" in order
            ? daysAgo(order.orderedDaysAgo, 14, 20)
            : null;
        const receivedAt =
          "receivedDaysAgo" in order
            ? daysAgo(order.receivedDaysAgo, 13, 30)
            : null;
        const updatedAt = receivedAt ?? orderedAt ?? approvedAt ?? createdAt;
        orderIds.push(seedId("71000000", index + 1));
        return [
          seedId("71000000", index + 1),
          productId,
          order.quantity,
          order.receivedQuantity,
          product.unitCost,
          product.supplierName,
          order.status,
          order.isAutomatic,
          testUserId,
          approvedAt ? testUserId : null,
          "rejectionNote" in order ? order.rejectionNote : null,
          createdAt,
          updatedAt,
          orderedAt,
          receivedAt,
        ];
      }),
    );

    const shortfallOrderIndex = demoOrders.findIndex(
      (order) => order.status === "Partially Received",
    );
    if (shortfallOrderIndex >= 0) {
      const order = demoOrders[shortfallOrderIndex]!;
      if (!("receivedDaysAgo" in order)) {
        throw new Error("The partial order is missing its receipt date.");
      }
      const productId = productIds.get(order.sku);
      if (!productId) {
        throw new Error(`Could not resolve product for ${order.sku}.`);
      }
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
            seedId("81000000", 1),
            orderIds[shortfallOrderIndex]!,
            productId,
            order.quantity,
            order.receivedQuantity,
            order.quantity - order.receivedQuantity,
            daysAgo(order.receivedDaysAgo, 14, 0),
          ],
        ],
      );
    }
  });

  console.info(
    "Test data seeded for test-001. Existing records were left unchanged.",
  );
}

void seed().catch((error: unknown) => {
  console.error("Test data seeding failed.", error);
  process.exitCode = 1;
});
