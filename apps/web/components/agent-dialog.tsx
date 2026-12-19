"use client";

import { Check, Copy, Plugs } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ds/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const MCP = process.env.NEXT_PUBLIC_MCP_URL ?? "http://localhost:8001/mcp";

function Field({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium">{label}</span>
      <div className="flex items-center gap-2 rounded-xl bg-muted py-1.5 pr-1.5 pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{text}</code>
        <Button type="button" variant="ghost" size="sm" aria-label={`Copy ${label}`} onClick={() => void copy()} className="size-8 shrink-0 px-0">
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </Button>
      </div>
    </div>
  );
}

export function AgentDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-muted-foreground"><Plugs className="size-4" />Use with your agent</Button>
      </DialogTrigger>
      <DialogContent className="gap-4 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Use with your agent</DialogTitle>
          <DialogDescription className="sr-only">MCP URL and connection requirements.</DialogDescription>
        </DialogHeader>
        <Field label="MCP URL" text={MCP} />
        <p className="text-sm text-muted-foreground">
          This MCP server runs locally on your device. Configure your personal MCP process with your SupplySync login; it signs in to the API and keeps your bearer token on your device. Do not share your password or token with an agent. MCP returns limited inventory details, so only connect trusted agents.
        </p>
      </DialogContent>
    </Dialog>
  );
}
