import type { FeatureRoute } from "../../http/route.js";

export const administrationRoutes: readonly FeatureRoute[] = [
  {
    method: "GET",
    path: "/admin/overview",
    operationId: "getAdminOverview",
    requiredRoles: ["Admin"],
  },
  {
    method: "GET",
    path: "/admin/users",
    operationId: "listAdminUsers",
    requiredRoles: ["Admin"],
  },
  {
    method: "PATCH",
    path: "/admin/users/{user_id}",
    operationId: "updateAdminUser",
    requiredRoles: ["Admin"],
  },
  {
    method: "POST",
    path: "/admin/reset",
    operationId: "resetDemoDatabase",
    requiredRoles: ["Admin"],
  },
];
