import type { FeatureRoute } from "../../http/route.js";

export const aiRoutes: readonly FeatureRoute[] = [
  { method: "POST", path: "/ai/chat", operationId: "chatWithInventoryAssistant" },
  { method: "GET", path: "/ai/summary", operationId: "getAISummary" },
];
