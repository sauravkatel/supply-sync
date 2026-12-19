export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

export type Role = "Admin" | "Manager" | "Warehouse Staff";

export interface FeatureRoute {
  method: HttpMethod;
  path: string;
  operationId: string;
  public?: boolean;
  requiredRoles?: readonly Role[];
}
