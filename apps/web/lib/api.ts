import type {
  AiChatResponse, AuditEntry, BusinessSummary, CreateOrderRequest, CreateProductRequest, CreateStockMovementRequest,
  DashboardMetrics, LoginRequest, LoginResponse, Order, PaginatedResponse, Product, ReceiveOrderRequest,
  ReceiveOrderResponse, RegisterRequest, StockMovement, StockMovementResult, UpdateProductRequest,
  Role, User,
} from "@repo/api-contract";
import { ApiFail, handle } from "./mock";
import { analyticsOf, customerOf, customersOf, type Analytics, type Customer, type CustomerDetail } from "./sales";
import { getToken } from "./session";

const BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";
export const isRemoteApi = Boolean(BASE);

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
const sampleProducts = async () =>
  (await call<PaginatedResponse<Product>>("GET", "/products?page_size=100")).items;
const samplePage = <T>(items: T[]): PaginatedResponse<T> => ({
  items,
  total: items.length,
  page: 1,
  page_size: items.length,
});

export const api = {
  login: (b: LoginRequest) => call<LoginResponse>("POST", "/auth/login", b),
  register: (b: RegisterRequest) => call<LoginResponse>("POST", "/auth/register", b),
  me: () => call<User>("GET", "/auth/me"),
  audit: () => call<PaginatedResponse<AuditEntry>>("GET", "/audit?page_size=100"),
  customers: async () => samplePage(customersOf(await sampleProducts())),
  customer: async (id: string) => {
    const customer = customerOf(await sampleProducts(), id);
    if (!customer) throw new ApiFail(404, "not_found", "Customer not found");
    return customer;
  },
  analytics: async () => analyticsOf(await sampleProducts()),
  logout: () => call<unknown>("POST", "/auth/logout"),
  products: () => call<PaginatedResponse<Product>>("GET", "/products?page_size=100"),
  product: (id: string) => call<Product>("GET", `/products/${encodeURIComponent(id)}`),
  createProduct: (b: CreateProductRequest) => call<Product>("POST", "/products", b),
  updateProduct: (id: string, b: UpdateProductRequest) => call<Product>("PATCH", `/products/${id}`, b),
  movements: (productId?: string) =>
    call<PaginatedResponse<StockMovement>>(
      "GET",
      `/stock-movements?page_size=100${productId ? `&product_id=${encodeURIComponent(productId)}` : ""}`,
    ),
  createMovement: (b: CreateStockMovementRequest) => call<StockMovementResult>("POST", "/stock-movements", b),
  orders: (productId?: string) =>
    call<PaginatedResponse<Order>>(
      "GET",
      `/orders?page_size=100${productId ? `&product_id=${encodeURIComponent(productId)}` : ""}`,
    ),
  createOrder: (b: CreateOrderRequest) => call<Order>("POST", "/orders", b),
  approve: (id: string) => act(id, "approve"),
  reject: (id: string, note?: string) => act(id, "reject", { note }),
  markOrdered: (id: string) => act(id, "ordered"),
  cancel: (id: string) => act(id, "cancel"),
  receive: (id: string, b: ReceiveOrderRequest) => call<ReceiveOrderResponse>("POST", `/orders/${id}/receive`, b),
  dashboard: () => call<DashboardMetrics>("GET", "/dashboard"),
  chat: (message: string) => call<AiChatResponse>("POST", "/ai/chat", { message }),
  summary: () => call<BusinessSummary>("GET", "/ai/summary"),
  settings: () => call<{ company_name: string }>("GET", "/settings"),
  setCompany: (company_name: string) => call<{ company_name: string }>("PATCH", "/admin/settings", { company_name }),
  setRole: (role: Role) => call<User>("POST", "/auth/role", { role }),
  members: () => call<PaginatedResponse<User>>("GET", "/users?page_size=100"),
  addMember: (b: { name: string; email: string; password: string; role: Role }) => call<User>("POST", "/users", b),
  updateMember: (id: string, b: { role?: Role; is_active?: boolean }) => call<User>("PATCH", `/admin/users/${id}`, b),
  reset: () => call<unknown>("POST", "/admin/reset"),
};
