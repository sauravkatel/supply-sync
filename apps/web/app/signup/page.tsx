"use client";

import { Button } from "@/components/ds/button";
import { Logo } from "@repo/ui/icon";
import { Input, Select } from "@/components/ds/input";
import { useState } from "react";
import type { Role } from "@repo/api-contract";

const ROLES: Role[] = ["Warehouse Staff", "Manager", "Admin"];
import { api } from "../../lib/api";
import { setSession } from "../../lib/session";
import { errMsg } from "../../lib/use-load";
import { Notice } from "@/components/ds/notice";

export default function Signup() {
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("Warehouse Staff");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await api.register({ name, email, password, role });
      setSession({ token: r.access_token, user: r.user });
      location.replace("/dashboard");
    } catch (err) {
      setError(errMsg(err));
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-background p-6">
      <div className="flex w-full max-w-[22rem] flex-col items-center gap-9">
        <div className="flex flex-col items-center gap-6">
          <Logo size={52} />
          <h1 className="text-xl font-semibold tracking-tight">Create your account</h1>
        </div>
        <form onSubmit={submit} className="flex w-full flex-col gap-6">
          <div className="flex flex-col gap-4">
            <Input id="name" label="Name" placeholder="Your name" autoComplete="name" className="h-11 text-base" value={name} onChange={(e) => setName(e.target.value)} required />
            <Input id="email" label="Email address" type="email" placeholder="you@company.com" autoComplete="email" className="h-11 text-base" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input id="pw" label="Password" type="password" placeholder="Password" autoComplete="new-password" minLength={8} className="h-11 text-base" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <Select label="Position" value={role} onValueChange={(v) => setRole(v as Role)} options={ROLES.map((r) => ({ value: r, label: r }))} />
          {error ? <Notice bad>{error}</Notice> : null}
          <Button type="submit" className="h-11 w-full rounded-lg text-base font-medium">Create account</Button>
        </form>
        <p className="text-sm text-muted-foreground">
          Have an account? <a href="/login" className="text-foreground underline-offset-4 hover:underline">Sign in</a>
        </p>
      </div>
    </div>
  );
}
