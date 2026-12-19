import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { FeatureRoute, HttpMethod } from "./http/route.js";
import {
  getAuthenticatedUser,
  handleLogin,
  revokeBearerToken,
  sendForbidden,
  sendJson,
  sendUnauthorized,
} from "./modules/auth/auth.js";
import { administrationRoutes } from "./modules/administration/routes.js";
import { aiRoutes } from "./modules/ai/routes.js";
import { authRoutes } from "./modules/auth/routes.js";
import { dashboardRoutes } from "./modules/dashboard/routes.js";
import { inventoryRoutes } from "./modules/inventory/routes.js";
import { orderRoutes } from "./modules/orders/routes.js";
import { productRoutes } from "./modules/products/routes.js";
import { systemRoutes } from "./modules/system/routes.js";

const apiPrefix = "/api/v1";
const featureRoutes: readonly FeatureRoute[] = [
  ...systemRoutes,
  ...authRoutes,
  ...productRoutes,
  ...inventoryRoutes,
  ...orderRoutes,
  ...dashboardRoutes,
  ...aiRoutes,
  ...administrationRoutes,
];

interface RegisteredRoute extends FeatureRoute {
  pattern: RegExp;
}

const registeredRoutes: readonly RegisteredRoute[] = featureRoutes.map((route) => ({
  ...route,
  pattern: new RegExp(
    `^${`${apiPrefix}${route.path}`
      .split("/")
      .map((segment) =>
        segment.startsWith("{") && segment.endsWith("}")
          ? "[^/]+"
          : segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      )
      .join("/")}/?$`,
  ),
}));

async function handleRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const method = request.method as HttpMethod | undefined;
  const pathname = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`).pathname;
  const route = registeredRoutes.find(
    (candidate) => candidate.method === method && candidate.pattern.test(pathname),
  );

  if (!route) {
    sendJson(response, 404, {
      code: "not_found",
      message: "The requested resource was not found.",
    });
    return;
  }

  if (!route.public) {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      sendUnauthorized(response);
      return;
    }
    if (
      route.requiredRoles &&
      !route.requiredRoles.includes(user.role as (typeof route.requiredRoles)[number])
    ) {
      sendForbidden(response, route.requiredRoles);
      return;
    }
  }

  if (route.operationId === "login") {
    await handleLogin(request, response);
    return;
  }

  if (route.operationId === "logout") {
    revokeBearerToken(request);
    response.writeHead(204);
    response.end();
    return;
  }

  if (route.operationId === "getCurrentUser") {
    const user = await getAuthenticatedUser(request);
    if (user) {
      sendJson(response, 200, user);
      return;
    }
  }

  if (route.operationId === "getHealth") {
    sendJson(response, 200, { status: "ok" });
    return;
  }

  sendJson(response, 501, {
    code: "not_implemented",
    message: `The ${route.operationId} endpoint is scaffolded but not implemented.`,
  });
}

export function createApiServer(): Server {
  return createServer((request, response) => {
    void handleRequest(request, response).catch((error) => {
      console.error("API request failed.", error);
      if (!response.headersSent) {
        sendJson(response, 500, {
          code: "internal_error",
          message: "The request could not be completed.",
        });
      } else {
        response.end();
      }
    });
  });
}
