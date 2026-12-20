import type { FeatureRoute } from "../../http/route.js";

export const authRoutes: readonly FeatureRoute[] = [
  { method: "POST", path: "/auth/signin", operationId: "signin", public: true },
  { method: "POST", path: "/auth/login", operationId: "login", public: true },
  { method: "POST", path: "/auth/register", operationId: "register", public: true },
  { method: "POST", path: "/auth/logout", operationId: "logout" },
  { method: "GET", path: "/auth/me", operationId: "getCurrentUser" },
  { method: "POST", path: "/auth/role", operationId: "setOwnRole" },
];
