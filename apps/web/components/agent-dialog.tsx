"use client";

import type { User } from "@repo/api-contract";
import { Plugs } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ds/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";
const TSX = "/path/to/supply-sync/apps/mcp/node_modules/.bin/tsx";
const MAIN = "/path/to/supply-sync/apps/mcp/src/main.ts";
const TAB = "flex-none rounded-full border-0 px-3.5 after:hidden hover:bg-accent/50 focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none data-[state=active]:border-0 data-[state=active]:bg-accent data-[state=active]:shadow-none dark:data-[state=active]:border-0";

function Snippet({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };
  return (
    <div className="flex flex-col gap-2">
      <pre className="max-h-64 overflow-auto rounded-xl bg-muted p-3 font-mono text-xs break-all whitespace-pre-wrap text-muted-foreground">{text}</pre>
      <div><Button size="sm" variant="secondary" onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Button></div>
    </div>
  );
}

export function AgentDialog({ user }: { user: User }) {
  const [writes, setWrites] = useState(false);
  const env = {
    SUPPLY_SYNC_API_URL: API,
    SUPPLY_SYNC_EMAIL: user.email,
    SUPPLY_SYNC_PASSWORD: "your-password",
    ...(writes ? { SUPPLY_SYNC_ALLOW_WRITES: "1" } : {}),
  };
  const json = JSON.stringify({ mcpServers: { "supply-sync": { command: TSX, args: [MAIN], env } } }, null, 2);
  const cmd = `claude mcp add supply-sync ${Object.entries(env).map(([k, v]) => `-e ${k}=${v}`).join(" ")} -- ${TSX} ${MAIN}`;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm"><Plugs className="size-4" />Use with your agent</Button>
      </DialogTrigger>
      <DialogContent className="gap-4 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Use with your agent</DialogTitle>
          <DialogDescription>Let Claude or another MCP client read this inventory. It signs in as {user.email}, so your role decides what it can see.</DialogDescription>
        </DialogHeader>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={writes} onChange={(e) => setWrites(e.target.checked)} />
          Allow changes (approve, receive, record movements)
        </label>
        <Tabs defaultValue="desktop" className="gap-3">
          <TabsList variant="line" className="gap-1">
            <TabsTrigger value="desktop" className={TAB}>Claude Desktop</TabsTrigger>
            <TabsTrigger value="code" className={TAB}>Claude Code</TabsTrigger>
          </TabsList>
          <TabsContent value="desktop"><Snippet text={json} /></TabsContent>
          <TabsContent value="code"><Snippet text={cmd} /></TabsContent>
        </Tabs>
        <p className="text-xs text-muted-foreground">Replace /path/to with where this repo is on your machine, and your-password with your password. Claude Desktop reads claude_desktop_config.json.</p>
      </DialogContent>
    </Dialog>
  );
}
