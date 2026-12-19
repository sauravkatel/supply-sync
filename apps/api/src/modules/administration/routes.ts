import type { FeatureRoute } from "../../http/route.js";

export const administrationRoutes: readonly FeatureRoute[] = [
  {
    method: "POST",
    path: "/admin/reset",
    operationId: "resetDemoDatabase",
    requiredRoles: ["Admin"],
  },
];
