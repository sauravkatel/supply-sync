"use client";

import { type CSSProperties, useState } from "react";

const pad = (n: number) => String(n + 1);

export function Steps({ items }: { items: { title: string; body: string }[] }) {
  const [i, setI] = useState(0);
  const cur = items[i];
  if (!cur) return null;
  const last = items.length - 1;
  return (
    <div className="sp-stepper">
      <div className="sp-stepper-track" style={{ "--p": i / last } as CSSProperties}>
        <span className="sp-stepper-bar"><span /></span>
        {items.map((t, n) => (
          <button key={t.title} type="button" aria-label={t.title} aria-current={n === i} data-done={n <= i} onClick={() => setI(n)}>
            <em>{pad(n)}</em>
            <small>{t.title}</small>
          </button>
        ))}
      </div>
      <div className="sp-stepper-body" key={i}>
        <h3>{cur.title}</h3>
        <p>{cur.body}</p>
      </div>
      <div className="sp-stepper-nav">
        <button type="button" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
        <button type="button" disabled={i === last} onClick={() => setI(i + 1)}>Next</button>
      </div>
    </div>
  );
}

export function Flip({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="sp-flips">
      {items.map((f, n) => (
        <button
          key={f.q}
          type="button"
          className="sp-flip"
          data-on={open === n}
          aria-label={f.q}
          aria-expanded={open === n}
          aria-describedby={`faq-a-${n}`}
          onClick={() => setOpen(open === n ? null : n)}
        >
          <span className="f" aria-hidden>
            <span className="top"><i className="num">{String(n + 1).padStart(2, "0")}</i><i className="x">+</i></span>
            <b>{f.q}</b>
          </span>
          <span className="b" id={`faq-a-${n}`} aria-hidden={open !== n}>
            <span className="top"><i className="num">Answer</i><i className="x">×</i></span>
            {f.a}
          </span>
        </button>
      ))}
    </div>
  );
}
