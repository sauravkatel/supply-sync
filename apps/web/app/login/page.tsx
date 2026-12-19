"use client";

import { Button } from "@/components/ds/button";
import { Logo } from "@repo/ui/icon";
import { Input } from "@/components/ds/input";
import { useState } from "react";
import { api } from "../../lib/api";
import { DEMO_ACCOUNTS } from "../../lib/mock";
import { setSession } from "../../lib/session";
import { errMsg } from "../../lib/use-load";
import { Notice } from "@/components/ds/notice";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await api.login({ email, password });
      setSession({ token: r.access_token, user: r.user });
      location.replace("/dashboard");
    } catch (err) {
      setError(errMsg(err));
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-background p-5">
      <div className="flex w-full max-w-sm flex-col items-center gap-8">
        <div className="flex flex-col items-center gap-5">
          <Logo size={44} />
          <h1 className="text-lg font-medium">Sign in to SupplySync</h1>
        </div>
        <form onSubmit={submit} className="flex w-full flex-col gap-5">
          <Input id="email" label="Email address" type="email" placeholder="you@company.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input id="pw" label="Password" type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {error ? <Notice bad>{error}</Notice> : null}
          <Button type="submit" className="h-10 w-full rounded-lg font-medium">Sign in</Button>
        </form>
        <div className="flex w-full flex-col gap-3">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />Or try a demo account<span className="h-px flex-1 bg-border" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <Button key={a.id} type="button" size="sm" variant="secondary" className="h-9 rounded-lg border border-input bg-transparent text-muted-foreground shadow-none hover:bg-accent hover:text-foreground" onClick={() => { setEmail(a.email); setPassword(a.password); }}>
                {a.role}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
