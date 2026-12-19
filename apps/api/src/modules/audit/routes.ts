import type { FeatureRoute } from "../../http/route.js";

export const auditRoutes: readonly FeatureRoute[] = [
  {
    method: "GET",
    path: "/audit",
    operationId: "listAuditEntries",
    requiredRoles: ["Admin", "Manager"],
  },
];
