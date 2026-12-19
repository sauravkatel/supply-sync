"use client";

import { Check, Copy } from "@phosphor-icons/react";
import { useState } from "react";

export function CopyChip({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* clipboard can be blocked; the visual feedback still shows */
    }
    setDone(true);
    setTimeout(() => setDone(false), 1600);
  };
  return (
    <button type="button" className="sp-install" data-copied={done} onClick={copy} aria-label={`Copy ${text}`}>
      <code>
        <span className="p" aria-hidden>$</span>
        {label} <span className="tok">{text}</span>
      </code>
      <span className="sp-install-copy" aria-hidden>
        <Copy className="is-copy" />
        <Check className="is-check" />
      </span>
      <span className="sr-only" aria-live="polite">{done ? "Copied" : ""}</span>
    </button>
  );
}
