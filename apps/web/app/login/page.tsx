"use client";

import { Button } from "@/components/ds/button";
import { Logo } from "@repo/ui/icon";
import { Input } from "@/components/ds/input";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { DEMO_ACCOUNTS } from "../../lib/mock";
import { getSession, setSession } from "../../lib/session";
import { formError } from "../../lib/validate";
import { useCompany } from "../../lib/company";
import { errMsg } from "../../lib/use-load";
import { Notice } from "@/components/ds/notice";
import { isRemoteApi } from "../../lib/api";

export default function Login() {
  const [checkingSession, setCheckingSession] = useState(true);
  const [email, setEmail] = useState("");
  const company = useCompany();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (getSession()?.token) {
      location.replace("/dashboard");
      return;
    }
    setCheckingSession(false);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const bad = formError(e.currentTarget as HTMLFormElement);
    if (bad) return setError(bad);
    try {
      const r = await api.login({ email, password });
      setSession({ token: r.access_token, user: r.user });
      location.replace("/dashboard");
    } catch (err) {
      setError(errMsg(err));
    }
  };

  if (checkingSession) return null;

  return (
    <div className="grid min-h-screen place-items-center bg-background p-6">
      <div className="flex w-full max-w-[22rem] flex-col items-center gap-9">
        <div className="flex flex-col items-center gap-6">
          <Logo size={52} />
          <h1 className="text-xl font-semibold tracking-tight">Sign in to SupplySync</h1>
          {company ? <p className="text-sm text-muted-foreground">{company}</p> : null}
        </div>
        <form noValidate onSubmit={submit} className="flex w-full flex-col gap-6">
          <div className="flex flex-col gap-4">
            <Input id="email" label="Email address" type="email" placeholder="you@company.com" autoComplete="email" className="h-11 text-base" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input id="pw" label="Password" type="password" placeholder="Password" autoComplete="current-password" className="h-11 text-base" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error ? <Notice bad>{error}</Notice> : null}
          <Button type="submit" className="h-11 w-full rounded-lg text-base font-medium">Sign in</Button>
        </form>
        <p className="text-sm text-muted-foreground">
          No account yet? <a href="/signup" className="text-foreground underline-offset-4 hover:underline">Create account</a>
        </p>
        {!isRemoteApi ? (
          <p className="flex flex-wrap justify-center gap-x-1 text-sm text-muted-foreground">
            Demo:
            {DEMO_ACCOUNTS.map((a, i) => (
              <span key={a.id}>
                <button type="button" className="text-foreground underline-offset-4 hover:underline" onClick={() => { setEmail(a.email); setPassword(a.password); }}>{a.role}</button>
                {i < DEMO_ACCOUNTS.length - 1 ? "," : ""}
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </div>
  );
}
