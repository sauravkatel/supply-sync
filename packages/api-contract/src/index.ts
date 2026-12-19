export type Role = "Admin" | "Manager" | "Warehouse Staff";

export type MovementType = "IN" | "OUT" | "ADJUSTMENT";
export type OrderStatus =
  | "Pending"
  | "Approved"
  | "Ordered"
  | "Received"
  | "Partially Received"
  | "Rejected"
  | "Cancelled";

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface Health {
  status: "ok";
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export type PaginatedUsers = PaginatedResponse<User>;

export interface CreateUserRequest {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: "bearer";
  user: User;
}

export interface AuditEntry {
  id: string;
  at: string;
  user_name: string;
  role: Role;
  action: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  unit: string;
  minimum_stock: number;
  target_stock: number;
  supplier_name: string;
  unit_cost: number;
  current_stock: number;
  created_at: string;
  updated_at: string;
}

export type CreateProductRequest = Omit<
  Product,
  "id" | "current_stock" | "created_at" | "updated_at"
>;
export type UpdateProductRequest = Partial<CreateProductRequest>;

export interface StockMovement {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  quantity: number;
  movement_type: MovementType;
  user_id: string;
  user_name: string;
  note: string | null;
  timestamp: string;
}

export interface CreateStockMovementRequest {
  product_id: string;
  quantity: number;
  movement_type: MovementType;
  note?: string;
}

export interface Order {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  quantity: number;
  received_quantity: number;
  unit_cost: number;
  supplier_name: string;
  status: OrderStatus;
  is_automatic: boolean;
  created_by: string;
  approved_by: string | null;
  rejection_note: string | null;
  created_at: string;
  updated_at: string;
  ordered_at: string | null;
  received_at: string | null;
}

export interface StockMovementResult {
  movement: StockMovement;
  product: Product;
  automatic_order: Order | null;
}

export interface CreateOrderRequest {
  product_id: string;
  quantity: number;
  is_automatic?: false;
}

export interface RejectOrderRequest {
  note?: string;
}

export interface ReceiveOrderRequest {
  received_quantity: number;
  note?: string;
}

export interface ReceiveOrderResponse {
  order: Order;
  shortfall: number;
  current_stock: number;
  delivery_shortfall_id: string | null;
}

export interface DashboardMetrics {
  low_stock_count: number;
  pending_approval_count: number;
  delivery_shortfall_count: number;
  total_inventory_value: number;
  recent_movements: StockMovement[];
  movement_chart: Array<{
    date: string;
    in_quantity: number;
    out_quantity: number;
  }>;
}

export interface Shortfall {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  ordered_quantity: number;
  received_quantity: number;
  shortfall_quantity: number;
  recorded_at: string;
}

export interface AiChatRequest {
  message: string;
}

export interface AiChatResponse {
  answer: string;
  supporting_data: Record<string, unknown>;
}

export interface BusinessSummary {
  summary: string;
  /** "ai" when the model wrote it, "fallback" when it was assembled from the data alone. */
  source?: "ai" | "fallback";
  low_stock_products: Product[];
  pending_orders: Order[];
  recent_shortfalls: Shortfall[];
  top_moving_products: Array<{
    product_id: string;
    product_name: string;
    movement_quantity: number;
  }>;
}

export interface ResetDatabaseResponse {
  reset: true;
  seeded_products: number;
  seeded_users: number;
  seeded_movements: number;
}

export interface AdminUser extends User {
  is_active: boolean;
  created_at: string;
}

export interface AdminOverview {
  total_users: number;
  active_users: number;
  users_by_role: Array<{
    role: Role;
    count: number;
    active_count: number;
  }>;
  total_products: number;
  low_stock_products: number;
  stock_movement_count: number;
  total_orders: number;
  pending_orders: number;
  delivery_shortfalls: number;
  total_inventory_value: number;
}

/** The demo business SupplySync is set up for. */
export const COMPANY = {
  name: "Morang Bakery Pvt. Ltd.",
  short: "Morang Bakery",
  location: "Biratnagar, Koshi",
} as const;
