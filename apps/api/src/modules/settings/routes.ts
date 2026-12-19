import type { FeatureRoute } from "../../http/route.js";

export const settingsRoutes: readonly FeatureRoute[] = [
  { method: "GET", path: "/settings", operationId: "getSettings", public: true },
  { method: "PATCH", path: "/admin/settings", operationId: "updateSettings", requiredRoles: ["Admin"] },
];
