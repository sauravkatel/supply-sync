import type {
  AiChatResponse, BusinessSummary, CreateOrderRequest, CreateProductRequest, CreateStockMovementRequest,
  DashboardMetrics, LoginRequest, LoginResponse, Order, PaginatedResponse, Product, ReceiveOrderRequest,
  ReceiveOrderResponse, StockMovement, UpdateProductRequest,
} from "@repo/api-contract";
import { ApiFail, handle } from "./mock";
import { getToken } from "./session";

const BASE = process.env.NEXT_PUBLIC_API_URL;

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getToken();
  if (!BASE) return handle(method, path, body, token) as T;
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
  if (!res.ok) throw new ApiFail(res.status, data?.code ?? "error", data?.message ?? res.statusText);
  return data as T;
}

const act = (id: string, a: string, body?: unknown) => call<Order>("POST", `/orders/${id}/${a}`, body);

export const api = {
  login: (b: LoginRequest) => call<LoginResponse>("POST", "/auth/login", b),
  logout: () => call<unknown>("POST", "/auth/logout"),
  products: () => call<PaginatedResponse<Product>>("GET", "/products?page_size=100"),
  createProduct: (b: CreateProductRequest) => call<Product>("POST", "/products", b),
  updateProduct: (id: string, b: UpdateProductRequest) => call<Product>("PATCH", `/products/${id}`, b),
  movements: () => call<PaginatedResponse<StockMovement>>("GET", "/stock-movements?page_size=100"),
  createMovement: (b: CreateStockMovementRequest) => call<StockMovement>("POST", "/stock-movements", b),
  orders: () => call<PaginatedResponse<Order>>("GET", "/orders?page_size=100"),
  createOrder: (b: CreateOrderRequest) => call<Order>("POST", "/orders", b),
  approve: (id: string) => act(id, "approve"),
  reject: (id: string, note?: string) => act(id, "reject", { note }),
  markOrdered: (id: string) => act(id, "ordered"),
  cancel: (id: string) => act(id, "cancel"),
  receive: (id: string, b: ReceiveOrderRequest) => call<ReceiveOrderResponse>("POST", `/orders/${id}/receive`, b),
  dashboard: () => call<DashboardMetrics>("GET", "/dashboard"),
  chat: (message: string) => call<AiChatResponse>("POST", "/ai/chat", { message }),
  summary: () => call<BusinessSummary>("GET", "/ai/summary"),
  reset: () => call<unknown>("POST", "/admin/reset"),
};
