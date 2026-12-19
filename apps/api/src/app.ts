import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { FeatureRoute, HttpMethod } from "./http/route.js";
import {
  getAuthenticatedUser,
  handleLogin,
  handleRegister,
  revokeBearerToken,
  sendForbidden,
  sendJson,
  sendUnauthorized,
} from "./modules/auth/auth.js";
import { auditRoutes } from "./modules/audit/routes.js";
import { handleListAuditEntries } from "./modules/audit/audit.js";
import { recordAuditOnSuccess } from "./modules/audit/store.js";
import { administrationRoutes } from "./modules/administration/routes.js";
import { handleResetDemoDatabase } from "./modules/administration/administration.js";
import {
  handleGetAdminOverview,
  handleListAdminUsers,
  handleUpdateAdminUser,
} from "./modules/administration/management.js";
import { handleAiChat, handleAiSummary } from "./modules/ai/ai.js";
import { aiRoutes } from "./modules/ai/routes.js";
import { authRoutes } from "./modules/auth/routes.js";
import { dashboardRoutes } from "./modules/dashboard/routes.js";
import { handleGetDashboard } from "./modules/dashboard/dashboard.js";
import {
  handleCreateStockMovement,
  handleListStockMovements,
} from "./modules/inventory/inventory.js";
import { inventoryRoutes } from "./modules/inventory/routes.js";
import { orderRoutes } from "./modules/orders/routes.js";
import {
  handleApproveOrder,
  handleCancelOrder,
  handleCreateOrder,
  handleGetOrder,
  handleListOrders,
  handleMarkOrderOrdered,
  handleReceiveOrder,
  handleRejectOrder,
} from "./modules/orders/orders.js";
import {
  handleCreateProduct,
  handleGetProduct,
  handleListProducts,
  handleUpdateProduct,
} from "./modules/products/products.js";
import { productRoutes } from "./modules/products/routes.js";
import { handleGetSettings, handleUpdateSettings } from "./modules/settings/settings.js";
import { settingsRoutes } from "./modules/settings/routes.js";
import { systemRoutes } from "./modules/system/routes.js";
import { handleGetHealth } from "./modules/system/system.js";
import { userRoutes } from "./modules/users/routes.js";
import {
  handleCreateUser,
  handleGetUser,
  handleListUsers,
} from "./modules/users/users.js";

const apiPrefix = "/api/v1";
const featureRoutes: readonly FeatureRoute[] = [
  ...systemRoutes,
  ...authRoutes,
  ...auditRoutes,
  ...productRoutes,
  ...inventoryRoutes,
  ...orderRoutes,
  ...dashboardRoutes,
  ...aiRoutes,
  ...administrationRoutes,
  ...userRoutes,
  ...settingsRoutes,
];

interface RegisteredRoute extends FeatureRoute {
  pattern: RegExp;
}

const registeredRoutes: readonly RegisteredRoute[] = featureRoutes.map(
  (route) => ({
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
  }),
);
const corsAllowedMethods = [
  ...new Set(registeredRoutes.map((route) => route.method)),
  "OPTIONS",
].join(", ");

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  const method = request.method as HttpMethod | undefined;
  const pathname = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  ).pathname;
  const route = registeredRoutes.find(
    (candidate) =>
      candidate.method === method && candidate.pattern.test(pathname),
  );

  if (!route) {
    sendJson(response, 404, {
      code: "not_found",
      message: "The requested resource was not found.",
    });
    return;
  }

  let authenticatedUser: Awaited<ReturnType<typeof getAuthenticatedUser>> =
    null;
  if (!route.public) {
    authenticatedUser = await getAuthenticatedUser(request);
    if (!authenticatedUser) {
      sendUnauthorized(response);
      return;
    }
    if (
      route.requiredRoles &&
      !route.requiredRoles.includes(
        authenticatedUser.role as (typeof route.requiredRoles)[number],
      )
    ) {
      sendForbidden(response, route.requiredRoles);
      return;
    }
  }

  const auditAction: Record<string, string> = {
    createUser: "Created user",
    createProduct: "Created product",
    updateProduct: "Updated product",
    createStockMovement: "Recorded stock movement",
    createOrder: "Created order",
    approveOrder: "Approved order",
    rejectOrder: "Rejected order",
    markOrderOrdered: "Marked order as ordered",
    receiveOrder: "Received order",
    cancelOrder: "Cancelled order",
    updateAdminUser: "Updated user",
    resetDemoDatabase: "Reset demo data",
  };
  const action = auditAction[route.operationId];
  const auditUser = authenticatedUser;
  if (action && auditUser) {
    recordAuditOnSuccess(response, auditUser, action);
  }

  if (route.operationId === "login" || route.operationId === "signin") {
    await handleLogin(request, response);
    return;
  }

  if (route.operationId === "register") {
    await handleRegister(request, response);
    return;
  }

  if (route.operationId === "logout") {
    revokeBearerToken(request);
    response.writeHead(204);
    response.end();
    return;
  }

  if (route.operationId === "getCurrentUser") {
    if (authenticatedUser) {
      sendJson(response, 200, authenticatedUser);
      return;
    }
  }

  if (route.operationId === "listAuditEntries") {
    await handleListAuditEntries(request, response);
    return;
  }

  if (route.operationId === "listUsers") {
    await handleListUsers(request, response);
    return;
  }

  if (route.operationId === "getUser") {
    const userId = pathname.split("/").at(-1) ?? "";
    if (authenticatedUser) {
      await handleGetUser(userId, authenticatedUser, response);
    }
    return;
  }

  if (route.operationId === "createUser") {
    if (authenticatedUser) {
      await handleCreateUser(request, response, authenticatedUser);
    }
    return;
  }

  if (route.operationId === "listProducts") {
    await handleListProducts(request, response);
    return;
  }

  if (route.operationId === "createProduct") {
    await handleCreateProduct(request, response);
    return;
  }

  if (route.operationId === "getProduct") {
    const productId = pathname.split("/").filter(Boolean).at(-1) ?? "";
    await handleGetProduct(productId, response);
    return;
  }

  if (route.operationId === "updateProduct") {
    const productId = pathname.split("/").filter(Boolean).at(-1) ?? "";
    await handleUpdateProduct(productId, request, response);
    return;
  }

  if (route.operationId === "listStockMovements") {
    await handleListStockMovements(request, response);
    return;
  }

  if (route.operationId === "createStockMovement" && authenticatedUser) {
    await handleCreateStockMovement(request, response, authenticatedUser.id);
    return;
  }

  if (route.operationId === "listOrders") {
    await handleListOrders(request, response);
    return;
  }

  if (route.operationId === "createOrder") {
    if (authenticatedUser) {
      await handleCreateOrder(request, response, authenticatedUser);
    }
    return;
  }

  if (
    route.operationId === "getOrder" ||
    route.operationId === "approveOrder" ||
    route.operationId === "rejectOrder" ||
    route.operationId === "markOrderOrdered" ||
    route.operationId === "receiveOrder" ||
    route.operationId === "cancelOrder"
  ) {
    const segments = pathname.split("/").filter(Boolean);
    const orderId =
      route.operationId === "getOrder"
        ? (segments.at(-1) ?? "")
        : (segments.at(-2) ?? "");

    if (route.operationId === "getOrder") {
      await handleGetOrder(orderId, response);
    } else if (route.operationId === "approveOrder" && authenticatedUser) {
      await handleApproveOrder(orderId, authenticatedUser, response);
    } else if (route.operationId === "rejectOrder" && authenticatedUser) {
      await handleRejectOrder(orderId, request, authenticatedUser, response);
    } else if (route.operationId === "markOrderOrdered" && authenticatedUser) {
      await handleMarkOrderOrdered(orderId, authenticatedUser, response);
    } else if (route.operationId === "receiveOrder" && authenticatedUser) {
      await handleReceiveOrder(orderId, request, authenticatedUser, response);
    } else if (route.operationId === "cancelOrder" && authenticatedUser) {
      await handleCancelOrder(orderId, authenticatedUser, response);
    }
    return;
  }

  if (route.operationId === "getHealth") {
    await handleGetHealth(response);
    return;
  }

  if (route.operationId === "getSettings") {
    await handleGetSettings(response);
    return;
  }

  if (route.operationId === "updateSettings") {
    await handleUpdateSettings(request, response);
    return;
  }

  if (route.operationId === "chatWithInventoryAssistant") {
    await handleAiChat(request, response);
    return;
  }

  if (route.operationId === "getAISummary") {
    await handleAiSummary(response);
    return;
  }

  if (route.operationId === "getDashboard") {
    await handleGetDashboard(response);
    return;
  }

  if (route.operationId === "getAdminOverview") {
    await handleGetAdminOverview(response);
    return;
  }

  if (route.operationId === "listAdminUsers") {
    await handleListAdminUsers(request, response);
    return;
  }

  if (route.operationId === "updateAdminUser" && authenticatedUser) {
    const userId = pathname.split("/").filter(Boolean).at(-1) ?? "";
    await handleUpdateAdminUser(userId, request, authenticatedUser, response);
    return;
  }

  if (route.operationId === "resetDemoDatabase") {
    await handleResetDemoDatabase(response);
    return;
  }

  sendJson(response, 501, {
    code: "not_implemented",
    message: `The ${route.operationId} endpoint is scaffolded but not implemented.`,
  });
}

export function handleApiRequest(
  request: IncomingMessage,
  response: ServerResponse,
): void {
  const origin = request.headers.origin;
  const allowedOrigins = (
    "*"
  )
    .split(",")
    .map((allowedOrigin) => allowedOrigin.trim())
    .filter(Boolean);
  response.setHeader("vary", "Origin");
  if (origin && allowedOrigins.includes(origin)) {
    response.setHeader("access-control-allow-origin", origin);
    response.setHeader(
      "access-control-allow-headers",
      "authorization, content-type",
    );
    response.setHeader("access-control-allow-methods", corsAllowedMethods);
  }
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
}

export function createApiServer(): Server {
  return createServer(handleApiRequest);
}
