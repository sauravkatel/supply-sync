import { AsyncLocalStorage } from "node:async_hooks";
import type { LoginResponse, PaginatedResponse } from "@repo/api-contract";

const BASE = process.env.SUPPLY_SYNC_API_URL ?? "http://localhost:8000/api/v1";
let token: string | undefined;
export const caller = new AsyncLocalStorage<string>();

async function login(): Promise<void> {
  const email = process.env.SUPPLY_SYNC_EMAIL;
  const password = process.env.SUPPLY_SYNC_PASSWORD;
  if (!email || !password) throw new Error("SUPPLY_SYNC_EMAIL and SUPPLY_SYNC_PASSWORD are required");
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`login failed (${res.status})`);
  token = ((await res.json()) as LoginResponse).access_token;
}

export async function api<T>(path: string, body?: unknown, retry = true): Promise<T> {
  const bearer = caller.getStore();
  if (!bearer && !token) await login();
  const res = await fetch(BASE + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${bearer ?? token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && retry && !bearer) {
    token = undefined;
    return api<T>(path, body, false);
  }
  const data = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
  if (!res.ok) throw new Error(`${data?.code ?? res.status}: ${data?.message ?? res.statusText}`);
  return data as T;
}

export type Params = Record<string, string | number | undefined>;

const query = (params: Params): string => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export async function all<T>(path: string, params: Params = {}): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 50; page++) {
    const r = await api<PaginatedResponse<T>>(path + query({ ...params, page, page_size: 100 }));
    items.push(...r.items);
    if (items.length >= r.total || r.items.length === 0) break;
  }
  return items;
}
