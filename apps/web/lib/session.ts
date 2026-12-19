import type { User } from "@repo/api-contract";

export type Session = { token: string; user: User };
const KEY = "ss-session";

export function getSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Session | null;
  } catch {
    return null;
  }
}
export const getToken = () => getSession()?.token ?? null;
export const setSession = (s: Session | null) =>
  s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY);
