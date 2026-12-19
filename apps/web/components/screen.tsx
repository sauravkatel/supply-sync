"use client";

import type { User } from "@repo/api-contract";
import { Logo } from "@repo/ui/icon";
import { Truck, ListChecks, UsersThree, ChartLineUp, ClipboardText as ClipboardList, Plus, SquaresFour as LayoutDashboard, Package, Sparkle as Sparkles, ArrowsLeftRight as ArrowLeftRight } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ds/notice";
import { NavUser } from "@/components/nav-user";
import { NotifBell } from "@/components/notif-bell";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarInset,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger,
} from "@/components/ui/sidebar";
import { api } from "../lib/api";
import { useCompany } from "../lib/company";
import { ApiFail } from "../lib/mock";
import { getSession, setSession } from "../lib/session";

const nav: { href: string; label: string; Icon: typeof Package; roles?: User["role"][] }[] = [
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/products", label: "Products", Icon: Package },
  { href: "/suppliers", label: "Suppliers", Icon: Truck },
  { href: "/customers", label: "Customers", Icon: UsersThree },
  { href: "/analytics", label: "Analytics", Icon: ChartLineUp },
  { href: "/movements", label: "Stock movements", Icon: ArrowLeftRight },
  { href: "/orders", label: "Orders", Icon: ClipboardList },
  { href: "/assistant", label: "AI assistant", Icon: Sparkles },
  { href: "/audit", label: "Audit log", Icon: ListChecks, roles: ["Admin", "Manager"] },
];

// survives client-side navigation so the shell does not blank out between pages
let shown: User | undefined;

export function Screen({
  href,
  title,
  subtitle,
  children,
}: {
  href: string;
  title: string | ((user: User) => string);
  subtitle?: string;
  children: (user: User) => ReactNode;
}) {
  const [user, setUser] = useState<User | undefined>(shown);
  const company = useCompany();
  const [authError, setAuthError] = useState<string>();
  useEffect(() => {
    let active = true;
    const session = getSession();
    if (!session?.token) {
      setSession(null);
      location.replace("/login");
      return;
    }

    if (session.user) setUser((shown = session.user));
    void api.me().then((authenticatedUser) => {
      if (!active) return;
      setSession({ token: session.token, user: authenticatedUser });
      setUser((shown = authenticatedUser));
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiFail && error.status === 401) {
        setSession(null);
        location.replace("/login");
        return;
      }
      setAuthError(error instanceof Error ? error.message : String(error));
    });

    return () => {
      active = false;
    };
  }, []);
  if (!user) {
    return authError ? (
      <div className="p-6">
        <Notice bad>
          {authError} <a href="/login" className="underline">Return to sign in</a>
        </Notice>
      </div>
    ) : null;
  }
  const heading = typeof title === "function" ? title(user) : title;

  const signOut = async () => {
    await api.logout().catch(() => null);
    setSession(null);
    location.replace("/login");
  };
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <div className="flex items-center gap-2 px-2 py-1 font-semibold">
            <Logo size={24} />
            <div className="leading-tight">SupplySync{company ? <div className="text-xs font-normal text-muted-foreground">{company}</div> : null}</div>
          </div>
        </SidebarHeader>
        <SidebarContent className="overflow-x-hidden overflow-y-auto [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent]">
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {nav.filter((item) => !item.roles || item.roles.includes(user.role)).map(({ href: h, label, Icon }) => (
                  <SidebarMenuItem key={h}>
                    <SidebarMenuButton asChild isActive={h === href} className="h-10 gap-3 px-3 text-[15px] [&>svg]:size-[18px]">
                      <Link href={h}>
                        <Icon />
                        <span>{label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <NavUser user={user} onSignOut={signOut} />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="flex h-14 items-center gap-2 px-4">
          <SidebarTrigger />
          <div className="ml-auto flex items-center gap-1">
            <NotifBell user={user} />
            <Button asChild size="sm"><a href="/orders#new"><Plus weight="bold" className="text-primary-foreground" />New order</a></Button>
          </div>
        </header>
        <main className="animate-enter motion-reduce:animate-none mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 pt-2 md:p-8 md:pt-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{heading}</h1>
            {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
          {children(user)}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
