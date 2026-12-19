"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

const fallback = process.env.NEXT_PUBLIC_COMPANY_NAME ?? "";
let name = fallback;
let loaded = false;
const subs = new Set<(n: string) => void>();

export const setCompany = (n: string) => {
  name = n || fallback;
  subs.forEach((f) => f(n));
};

export function useCompany(): string {
  const [v, set] = useState(name);
  useEffect(() => {
    subs.add(set);
    if (!loaded) {
      loaded = true;
      api.settings().then((s) => setCompany(s.company_name), () => { loaded = false; });
    }
    return () => {
      subs.delete(set);
    };
  }, []);
  return v;
}
