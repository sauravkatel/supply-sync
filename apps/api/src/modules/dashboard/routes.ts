import type { FeatureRoute } from "../../http/route.js";

export const dashboardRoutes: readonly FeatureRoute[] = [
  { method: "GET", path: "/dashboard", operationId: "getDashboard" },
];
