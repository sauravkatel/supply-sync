"use client";

import { ArrowUp, CaretRight as ChevronRight, ClipboardText as ClipboardCheck, Package as PackageMinus, ArrowCounterClockwise as RotateCcw, Sparkle as Sparkles, TrendUp as TrendingUp, Truck } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { AgentDialog } from "../../components/agent-dialog";
import { Screen } from "../../components/screen";
import { api } from "../../lib/api";
import { errMsg } from "../../lib/use-load";

type Msg = { me?: boolean; text: string; data?: Record<string, unknown>; bad?: boolean };

const ideas = [
  { q: "Which products are below minimum stock?", hint: "Spot what needs restocking", Icon: PackageMinus },
  { q: "What orders are waiting for approval?", hint: "Pending reorder requests", Icon: ClipboardCheck },
  { q: "Which products have the highest stock movement?", hint: "Your fastest movers", Icon: TrendingUp },
  { q: "Show recent delivery shortfalls.", hint: "Short or missing deliveries", Icon: Truck },
];

function Bot() {
  return (
    <div className="grid size-8 shrink-0 place-items-center rounded-full bg-[#2b2b2f] text-neutral-200">
      <Sparkles className="size-4" />
    </div>
  );
}

function Bubble({ m }: { m: Msg }) {
  const hasData = !!m.data && Object.keys(m.data).length > 0;
  if (m.me)
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">{m.text}</div>
      </div>
    );
  return (
    <div className="flex items-start gap-3">
      <Bot />
      <div className="min-w-0 flex-1 pt-1">
        <p className={cn("text-sm leading-relaxed whitespace-pre-wrap", m.bad && "text-destructive")}>{m.text}</p>
        {hasData ? (
          <Collapsible className="group/data mt-3">
            <CollapsibleTrigger className="flex cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground">
              <ChevronRight className="size-3.5 transition-transform group-data-[state=open]/data:rotate-90" />
              Supporting data
            </CollapsibleTrigger>
            <CollapsibleContent>
              <pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-muted p-3 font-mono text-xs break-words whitespace-pre-wrap text-muted-foreground">
                {JSON.stringify(m.data, null, 2)}
              </pre>
            </CollapsibleContent>
          </Collapsible>
        ) : null}
      </div>
    </div>
  );
}

function Body() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, busy]);

  const ask = async (q: string) => {
    q = q.trim();
    if (!q || busy) return;
    setMsgs((m) => [...m, { me: true, text: q }]);
    setText("");
    setBusy(true);
    try {
      const r = await api.chat(q);
      setMsgs((m) => [...m, { text: r.answer, data: r.supporting_data }]);
    } catch (x) {
      setMsgs((m) => [...m, { text: errMsg(x), bad: true }]);
    } finally {
      setBusy(false);
    }
  };

  const empty = msgs.length === 0;
  return (
    <div className="mx-auto flex h-[calc(100svh-11rem)] w-full max-w-3xl flex-col">
      <div className={cn("flex min-h-0 flex-1 flex-col gap-6 pb-4", !empty && "overflow-y-auto")}>
        {empty ? (
          <div className="my-auto flex flex-col items-center gap-4 py-2">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="hidden size-12 place-items-center [@media(min-height:720px)]:grid rounded-full bg-[#2b2b2f] text-neutral-200">
                <Sparkles className="size-6" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight">What do you want to know about your stock?</h2>
              <p className="text-sm text-muted-foreground">Pick a question or type your own below.</p>
            </div>
            <div className="grid w-full gap-3 sm:grid-cols-2">
              {ideas.map(({ q, hint, Icon }) => (
                <Button
                  key={q}
                  variant="secondary"
                  onClick={() => void ask(q)}
                  className="h-auto flex-col items-start gap-1.5 rounded-xl bg-muted px-4 py-3 text-left whitespace-normal hover:bg-accent dark:bg-muted dark:hover:bg-accent"
                >
                  <Icon className="size-4 text-neutral-500" />
                  <span className="text-sm font-medium">{q}</span>
                  <span className="hidden text-xs font-normal text-muted-foreground [@media(min-height:720px)]:block">{hint}</span>
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {msgs.map((m, i) => <Bubble key={i} m={m} />)}
            {busy ? (
              <div className="flex items-center gap-3">
                <Bot />
                <div className="flex gap-1" aria-label="Assistant is thinking" role="status">
                  {[0, 1, 2].map((d) => (
                    <span key={d} className="size-1.5 animate-bounce rounded-full bg-neutral-500" style={{ animationDelay: `${d * 120}ms` }} />
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
        <div ref={end} />
      </div>

      <div className="shrink-0 pt-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(text);
          }}
          onClick={() => box.current?.focus()}
          className="flex cursor-text items-end gap-1.5 rounded-3xl bg-muted py-2 pr-2 pl-3 shadow-lg"
        >
          {!empty ? (
            <Button type="button" variant="ghost" size="icon" title="New chat" aria-label="New chat" onClick={() => setMsgs([])} className="size-10 shrink-0 rounded-full text-neutral-500 hover:text-foreground">
              <RotateCcw className="size-4" />
            </Button>
          ) : null}
          <Textarea
            ref={box}
            aria-label="Question"
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask(text);
              }
            }}
            placeholder="Ask anything about your stock…"
            className={cn("max-h-40 min-h-10 flex-1 resize-none border-0 bg-transparent py-2.5 text-sm shadow-none focus-visible:border-transparent focus-visible:ring-0 dark:bg-transparent", empty ? "px-2" : "px-1")}
          />
          <Button
            type="submit"
            size="icon"
            disabled={!text.trim() || busy}
            aria-label="Send"
            className="size-10 shrink-0 rounded-full bg-foreground text-background hover:bg-foreground/90 disabled:bg-neutral-700 disabled:text-neutral-400 disabled:opacity-100 dark:disabled:bg-neutral-700"
          >
            <ArrowUp className="size-4" />
          </Button>
        </form>
        <div className="flex justify-center pt-1.5"><AgentDialog /></div>
      </div>
    </div>
  );
}

export default function Assistant() {
  return (
    <Screen href="/assistant" title="AI assistant" subtitle="Answers use live inventory data. Do not enter private or confidential information.">
      {() => <Body />}
    </Screen>
  );
}
