import type { FeatureRoute } from "../../http/route.js";

const userManagementRoles = ["Admin", "Manager"] as const;

export const userRoutes: readonly FeatureRoute[] = [
  {
    method: "GET",
    path: "/users",
    operationId: "listUsers",
    requiredRoles: userManagementRoles,
  },
  {
    method: "POST",
    path: "/users",
    operationId: "createUser",
    requiredRoles: userManagementRoles,
  },
  { method: "GET", path: "/users/{user_id}", operationId: "getUser" },
];
