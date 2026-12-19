import type { FeatureRoute } from "../../http/route.js";

const catalogueRoles = ["Admin", "Manager"] as const;

export const productRoutes: readonly FeatureRoute[] = [
  { method: "GET", path: "/products", operationId: "listProducts" },
  {
    method: "POST",
    path: "/products",
    operationId: "createProduct",
    requiredRoles: catalogueRoles,
  },
  { method: "GET", path: "/products/{product_id}", operationId: "getProduct" },
  {
    method: "PATCH",
    path: "/products/{product_id}",
    operationId: "updateProduct",
    requiredRoles: catalogueRoles,
  },
];
