"use client";

import type { Role, User } from "@repo/api-contract";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ds/badge";
import { Button } from "@/components/ds/button";
import { Input, Select } from "@/components/ds/input";
import { Notice } from "@/components/ds/notice";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "../lib/api";
import { setCompany, useCompany } from "../lib/company";
import { getSession, setSession } from "../lib/session";
import { errMsg } from "../lib/use-load";

const ROLES: Role[] = ["Admin", "Manager", "Warehouse Staff"];
const options = ROLES.map((r) => ({ value: r, label: r }));
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const TAB = "flex-none rounded-full border-0 px-3.5 after:hidden hover:bg-accent/50 focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none data-[state=active]:border-0 data-[state=active]:bg-accent data-[state=active]:shadow-none dark:data-[state=active]:border-0";

// no ambiguous characters (0 O 1 l I)
const CHARS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const tempPassword = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => CHARS[b % CHARS.length]).join("");

export function SettingsDialog({ user, open, onOpenChange }: { user: User; open: boolean; onOpenChange: (o: boolean) => void }) {
  const isAdmin = user.role === "Admin";
  const canSee = isAdmin || user.role === "Manager";
  const company = useCompany();
  const [name, setName] = useState("");
  const [members, setMembers] = useState<User[]>();
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<{ email: string; password: string }>();
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<string>();
  const [err, setErr] = useState<string>();
  const [addErr, setAddErr] = useState<string>();
  const [busy, setBusy] = useState(false);

  const load = () => api.members().then((r) => setMembers(r.items), (e: unknown) => setErr(errMsg(e)));
  useEffect(() => {
    if (!open) return;
    setErr(undefined);
    if (canSee) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => setName(company), [company, open]);

  const run = async (fn: () => Promise<unknown>, fail = setErr) => {
    setBusy(true);
    fail(undefined);
    try {
      await fn();
    } catch (e) {
      fail(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const saveName = () => run(async () => setCompany((await api.setCompany(name.trim())).company_name));
  const setRole = (id: string, role: Role) => run(async () => { await api.updateMember(id, { role }); await load(); });
  const setOwnRole = (role: Role) =>
    run(async () => {
      if (role === user.role) return;
      const u = await api.setRole(role);
      setSession({ token: getSession()!.token, user: u });
      location.reload();
    });
  const remove = (id: string) => run(async () => { await api.updateMember(id, { is_active: false }); setConfirm(undefined); await load(); });
  const add = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = tempPassword();
    const email = String(f.get("email")).trim();
    const person = String(f.get("name")).trim();
    if (!person || !/^\S+@\S+\.\S+$/.test(email)) {
      setAddErr("Enter a name and a valid email.");
      return;
    }
    void run(async () => {
      await api.addMember({ name: person, email, password, role: String(f.get("role")) as Role });
      setCreated({ email, password });
      await load();
    }, setAddErr);
  };
  const closeAdd = (o: boolean) => {
    setAdding(o);
    if (!o) {
      setCreated(undefined);
      setAddErr(undefined);
      setCopied(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(created?.password ?? "");
      setCopied(true);
    } catch {}
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] gap-4 overflow-hidden sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Settings</DialogTitle>
            <DialogDescription className="sr-only">Members and company name.</DialogDescription>
          </DialogHeader>
          <Tabs defaultValue="members" onValueChange={() => { setErr(undefined); setConfirm(undefined); }} className="gap-4">
            <TabsList variant="line" className="gap-1">
              <TabsTrigger value="members" className={TAB}>Members{members ? ` · ${members.length}` : ""}</TabsTrigger>
              <TabsTrigger value="company" className={TAB}>Company</TabsTrigger>
            </TabsList>
            {err ? <Notice bad>{err}</Notice> : null}
            <TabsContent value="members" className="flex h-80 max-h-[calc(100dvh-14rem)] min-h-48 flex-col gap-3">
              {isAdmin ? <div><Button size="sm" variant="secondary" onClick={() => closeAdd(true)}>Add member</Button></div> : null}
              {!canSee ? (
                <div className="flex flex-col gap-3">
                  <p className="text-sm text-muted-foreground">Managers and admins can see all members.</p>
                  <Select label="Your position" value={user.role} onValueChange={(v) => void setOwnRole(v as Role)} options={options} />
                </div>
              ) : null}
              <ul className="flex min-h-0 flex-1 flex-col divide-y overflow-x-hidden overflow-y-auto">
                {(members ?? []).map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-3">
                    <Avatar className="size-8"><AvatarFallback className="text-xs font-semibold">{initials(m.name)}</AvatarFallback></Avatar>
                    <div className="grid min-w-0 flex-1 leading-tight">
                      <span className="truncate text-sm font-medium">{m.name}{m.id === user.id ? " (you)" : ""}</span>
                      <span className="truncate text-xs text-muted-foreground">{m.email}</span>
                    </div>
                    {m.id === user.id ? (
                      <>
                        <div className="w-40"><Select aria-label="Your position" value={m.role} onValueChange={(v) => void setOwnRole(v as Role)} options={options} /></div>
                        {isAdmin ? <div className="w-[4.5rem]" /> : null}
                      </>
                    ) : isAdmin ? (
                      <>
                        <div className="w-40"><Select aria-label={`Role of ${m.name}`} value={m.role} onValueChange={(v) => void setRole(m.id, v as Role)} options={options} /></div>
                        <div className="w-[4.5rem] text-right">
                          {confirm === m.id ? (
                            <Button size="sm" variant="danger" disabled={busy} onClick={() => void remove(m.id)}>Confirm</Button>
                          ) : (
                            <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => setConfirm(m.id)}>Remove</Button>
                          )}
                        </div>
                      </>
                    ) : (
                      <Badge tone={m.role === "Admin" ? "ok" : "neutral"}>{m.role}</Badge>
                    )}
                  </li>
                ))}
              </ul>
            </TabsContent>
            <TabsContent value="company" className="h-80 max-h-[calc(100dvh-14rem)] min-h-48 overflow-y-auto">
              {isAdmin ? (
                <div className="flex flex-col gap-4">
                  <Input className="ring-0 focus-visible:ring-0" label="Company or institute name" placeholder="Shown in the sidebar and on the login page" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
                  <div><Button onClick={saveName} disabled={busy || name.trim() === company}>Save</Button></div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{company || "Not set"}</p>
              )}
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
      <Dialog open={adding} onOpenChange={closeAdd}>
        <DialogContent className="gap-4 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{created ? "Member added" : "Add member"}</DialogTitle>
            <DialogDescription className="sr-only">Add a member.</DialogDescription>
          </DialogHeader>
          {created ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">Share this password with {created.email}. It is shown once.</p>
              <code className="rounded-md bg-muted px-3 py-2 text-sm select-all">{created.password}</code>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Button>
                <Button onClick={() => closeAdd(false)}>Done</Button>
              </div>
            </div>
          ) : (
            <form noValidate onSubmit={add} className="flex flex-col gap-4">
              {addErr ? <Notice bad>{addErr}</Notice> : null}
              <Input name="name" label="Name" />
              <Input name="email" type="email" label="Email" />
              <Select name="role" label="Role" defaultValue="Warehouse Staff" options={options} />
              <div><Button type="submit" disabled={busy}>Add member</Button></div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
