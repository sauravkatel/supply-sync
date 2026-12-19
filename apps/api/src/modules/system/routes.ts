import type { FeatureRoute } from "../../http/route.js";

export const systemRoutes: readonly FeatureRoute[] = [
  { method: "GET", path: "/health", operationId: "getHealth", public: true },
];
