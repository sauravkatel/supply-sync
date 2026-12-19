import type { FeatureRoute } from "../../http/route.js";

export const inventoryRoutes: readonly FeatureRoute[] = [
  { method: "GET", path: "/stock-movements", operationId: "listStockMovements" },
  { method: "POST", path: "/stock-movements", operationId: "createStockMovement" },
];
