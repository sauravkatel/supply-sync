import type { FeatureRoute } from "../../http/route.js";

const approvalRoles = ["Admin", "Manager"] as const;

export const orderRoutes: readonly FeatureRoute[] = [
  { method: "GET", path: "/orders", operationId: "listOrders" },
  { method: "POST", path: "/orders", operationId: "createOrder" },
  { method: "GET", path: "/orders/{order_id}", operationId: "getOrder" },
  {
    method: "POST",
    path: "/orders/{order_id}/approve",
    operationId: "approveOrder",
    requiredRoles: approvalRoles,
  },
  {
    method: "POST",
    path: "/orders/{order_id}/reject",
    operationId: "rejectOrder",
    requiredRoles: approvalRoles,
  },
  {
    method: "POST",
    path: "/orders/{order_id}/ordered",
    operationId: "markOrderOrdered",
    requiredRoles: approvalRoles,
  },
  { method: "POST", path: "/orders/{order_id}/receive", operationId: "receiveOrder" },
  { method: "POST", path: "/orders/{order_id}/cancel", operationId: "cancelOrder" },
];
