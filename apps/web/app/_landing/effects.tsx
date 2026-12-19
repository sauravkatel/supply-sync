"use client";

import { useEffect } from "react";

/** Reveals [data-enter] elements as they scroll into view (staggered with --enter-i). */
export function Effects() {
  useEffect(() => {
    document.documentElement.classList.add("sp-js");
    const els = Array.from(document.querySelectorAll<HTMLElement>(".sp [data-enter]"));
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) {
      els.forEach((e) => e.setAttribute("data-entered", ""));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          en.target.setAttribute("data-entered", "");
          io.unobserve(en.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    els.forEach((e) => io.observe(e));
    return () => {
      io.disconnect();
      document.documentElement.classList.remove("sp-js");
    };
  }, []);
  return null;
}
