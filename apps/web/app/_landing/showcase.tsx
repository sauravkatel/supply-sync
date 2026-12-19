"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AssistantScreen, DashboardScreen, OrdersScreen, ProductsScreen } from "./screens";

const tabs = [
  { id: "dashboard", label: "Dashboard", screen: <DashboardScreen /> },
  { id: "products", label: "Products", screen: <ProductsScreen /> },
  { id: "orders", label: "Orders", screen: <OrdersScreen /> },
  { id: "assistant", label: "Assistant", screen: <AssistantScreen /> },
];

const W = 1200;
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));

export function Showcase() {
  const [active, setActive] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [turned, setTurned] = useState(false);
  const [chip, setChip] = useState({ x: 0, w: 0 });
  const [scale, setScale] = useState(0.8);
  const tabEls = useRef<(HTMLButtonElement | null)[]>([]);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const visible = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const go = useCallback((i: number) => {
    setActive((cur) => {
      if (i === cur) return cur;
      setPrev(cur);
      setDir(i > cur || (cur === tabs.length - 1 && i === 0) ? "next" : "back");
      setTurned(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setPrev(null), 1000);
      return i;
    });
  }, []);

  /* sliding chip under the selected tab */
  useLayoutEffect(() => {
    const measure = () => {
      const el = tabEls.current[active];
      if (el) setChip({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [active]);

  /* scale the fixed canvas to the stage width */
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / W));
    ro.observe(el);
    setScale(el.clientWidth / W);
    return () => ro.disconnect();
  }, []);

  /* the frame tilts back and settles flat as it scrolls into view */
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.transform = "none";
      return;
    }
    let raf = 0;
    const run = () => {
      raf = 0;
      const top = el.getBoundingClientRect().top;
      const vh = innerHeight;
      const p = clamp(1 - (top - vh * 0.3) / (vh * 0.55));
      const e = 1 - Math.pow(1 - p, 3);
      el.style.transform = `translateY(${(1 - e) * 36}px) rotateX(${(1 - e) * 22}deg) scale(${0.88 + 0.12 * e})`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    run();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  /* auto-advance while visible and not hovered */
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => (visible.current = !!e?.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    const id = setInterval(() => {
      if (visible.current && !paused.current && !document.hidden) setActive((cur) => {
        const n = (cur + 1) % tabs.length;
        setPrev(cur);
        setDir("next");
        setTurned(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setPrev(null), 1000);
        return n;
      });
    }, 5200);
    return () => {
      io.disconnect();
      clearInterval(id);
    };
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n = (active + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
    go(n);
    tabEls.current[n]?.focus();
  };

  return (
    <div
      className="sp-work"
      ref={root}
      onPointerEnter={() => (paused.current = true)}
      onPointerLeave={() => (paused.current = false)}
      onFocus={() => (paused.current = true)}
      onBlur={() => (paused.current = false)}
    >
      <div className="sp-tabs" role="tablist" aria-label="SupplySync screens" onKeyDown={onKey}>
        <span className="sp-tabs-chip" aria-hidden style={{ width: chip.w, transform: `translateX(${chip.x}px)` }} />
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabEls.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={i === active}
            aria-controls={`panel-${t.id}`}
            tabIndex={i === active ? 0 : -1}
            className="sp-tab"
            onClick={() => go(i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="sp-work-scene">
        <div className="sp-work-frame" ref={frame}>
          <div className="sp-work-stage" ref={stage} data-dir={dir}>
            {tabs.map((t, i) => (
              <div
                key={t.id}
                id={`panel-${t.id}`}
                role="tabpanel"
                aria-labelledby={`tab-${t.id}`}
                aria-hidden={i !== active}
                className="sp-shot"
                data-state={i === active ? "on" : i === prev ? "off" : "idle"}
                data-turned={turned ? "" : undefined}
              >
                <div className="sp-shot-in">
                  <div className="sp-canvas" style={{ transform: `scale(${scale})` }}>{t.screen}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
