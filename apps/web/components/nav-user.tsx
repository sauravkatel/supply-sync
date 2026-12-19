"use client";

import type { Role, User } from "@repo/api-contract";
import { Check, Fire, FireSimple, IdentificationBadge, CaretUp as ChevronUp, SignOut as LogOut, Monitor, Moon, Palette, Sun, Users } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api } from "@/lib/api";
import { DEMO_ACCOUNTS } from "@/lib/mock";
import { getSession, setSession } from "@/lib/session";
import { cn } from "@/lib/utils";

type Theme = "light" | "dark" | "ember" | "ember-light" | "system";

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

const apply = (t: Theme) => {
  const dark = t === "dark" || t === "ember" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.classList.toggle("ember", t === "ember");
  document.documentElement.classList.toggle("ember-light", t === "ember-light");
};

const themes: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "ember", label: "Ember dark", icon: Fire },
  { value: "ember-light", label: "Ember light", icon: FireSimple },
  { value: "system", label: "System", icon: Monitor },
];

// one shared row style so every icon and label lines up in the same two columns
const ROW = "h-9 gap-3 rounded-lg px-3 text-sm [&_svg]:size-4 [&_svg]:text-neutral-700 dark:[&_svg]:text-neutral-400";

function Face({ user, className }: { user: User; className?: string }) {
  return (
    <Avatar className={cn("size-8", className)}>
      <AvatarFallback className="bg-[#2b2b2f] text-xs font-semibold text-neutral-100">{initials(user.name)}</AvatarFallback>
    </Avatar>
  );
}

export function NavUser({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [theme, setTheme] = useState<Theme>("system");
  const [copied, setCopied] = useState(false);
  const [switching, setSwitching] = useState<string>();
  useEffect(() => {
    try {
      const t = localStorage.getItem("ss-theme");
      setTheme(t === "light" || t === "dark" || t === "ember" || t === "ember-light" ? t : "system");
    } catch {}
  }, []);
  const pick = (t: Theme) => {
    setTheme(t);
    apply(t);
    try {
      localStorage.setItem("ss-theme", t);
    } catch {}
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(user.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };
  const switchTo = async (a: (typeof DEMO_ACCOUNTS)[number]) => {
    if (a.id === user.id || switching) return;
    setSwitching(a.id);
    try {
      const r = await api.login({ email: a.email, password: a.password });
      setSession({ token: r.access_token, user: r.user });
      location.replace("/dashboard");
    } catch {
      setSwitching(undefined);
    }
  };
  const setRole = async (role: Role) => {
    if (role === user.role) return;
    try {
      const u = await api.setRole(role);
      setSession({ token: getSession()!.token, user: u });
      location.reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Could not change position");
    }
  };
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="group/acct outline-none focus-visible:ring-0 data-[state=open]:bg-sidebar-accent">
              <Face user={user} />
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">{user.role}</span>
              </div>
              <ChevronUp className="ml-auto size-4 shrink-0 text-neutral-500 transition-transform duration-200 group-data-[state=open]/acct:rotate-180" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-60 rounded-xl p-1.5 shadow-2xl" side="top" align="center" sideOffset={8}>
            <div className="flex items-center gap-3 px-3 py-3">
              <Face user={user} className="size-10 text-sm" />
              <div className="grid min-w-0 flex-1 justify-items-start">
                <span className="flex max-w-full items-center gap-1.5 text-sm font-semibold">
                  <span className="truncate">{user.name}</span>
                  <span className="shrink-0 text-[11px] font-normal text-muted-foreground">· {user.role}</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={copy}
                  title="Click to copy email"
                  className="group/mail h-auto max-w-full justify-start gap-1.5 px-0 py-0 text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-foreground has-[>svg]:px-0 dark:hover:bg-transparent"
                >
                  <span className="truncate">{copied ? "Copied to clipboard" : user.email}</span>
                </Button>
              </div>
            </div>
            <DropdownMenuSeparator className="mx-1" />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className={ROW}>
                <Users />
                Switch account
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-60 rounded-xl p-1.5 shadow-2xl">
                {DEMO_ACCOUNTS.map((a) => (
                  <DropdownMenuItem key={a.id} className="h-12 gap-3 rounded-lg px-3" disabled={a.id === user.id || !!switching} onSelect={(e) => { e.preventDefault(); void switchTo(a); }}>
                    <Face user={a} className="size-7 text-[10px]" />
                    <div className="grid min-w-0 flex-1 leading-tight">
                      <span className="truncate text-sm">{a.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{switching === a.id ? "Switching…" : a.role}</span>
                    </div>
                    {a.id === user.id ? <Check className="size-4 text-neutral-500" /> : null}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className={ROW}>
                <IdentificationBadge />
                Position
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-52 rounded-xl p-1.5 shadow-2xl">
                {(["Warehouse Staff", "Manager", "Admin"] as Role[]).map((r) => (
                  <DropdownMenuItem key={r} className="h-10 gap-3 rounded-lg px-3" onSelect={() => void setRole(r)}>
                    <span className="flex-1">{r}</span>
                    {r === user.role ? <Check className="size-4 text-neutral-500" /> : null}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <div className={cn("flex items-center rounded-lg px-3 py-1 text-sm", "h-10 gap-3 [&_svg]:size-4")}>
              <Palette className="text-neutral-700 dark:text-neutral-400" />
              <span className="flex-1">Theme</span>
              <ToggleGroup
                type="single"
                value={theme}
                onValueChange={(v) => v && pick(v as Theme)}
                aria-label="Theme"
                className="gap-0.5 rounded-lg bg-muted p-0.5"
              >
                {themes.map(({ value, label, icon: Icon }) => (
                  <ToggleGroupItem
                    key={value}
                    value={value}
                    aria-label={label}
                    title={label}
                    className="size-7 min-w-7 rounded-md px-0 text-neutral-500 transition-colors hover:bg-transparent hover:text-foreground data-[state=on]:bg-accent data-[state=on]:text-foreground data-[state=on]:hover:bg-accent"
                  >
                    <Icon />
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            <DropdownMenuSeparator className="mx-1" />
            <DropdownMenuItem variant="destructive" className="h-9 gap-3 rounded-lg px-3 text-sm [&_svg]:size-4" onSelect={onSignOut}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
