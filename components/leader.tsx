"use client";

import { Mark } from "./brand";
import { copy } from "@/content/copy";

/** The film-leader countdown on a first visit. The page is already there underneath, and any press skips it. */
export function Leader() {
  const leave = () => {
    document.documentElement.classList.remove("intro");
    try {
      localStorage.setItem("seen", "1");
    } catch {
      return;
    }
  };
  return (
    <button type="button" className="leader" tabIndex={-1} aria-label={copy.home.skipIntro} onClick={leave} onAnimationEnd={(e) => e.animationName === "leave" && leave()}>
      <svg viewBox="0 0 200 200" fill="none" stroke="currentColor" aria-hidden="true">
        <circle cx="100" cy="100" r="92" strokeWidth="1.5" /><circle cx="100" cy="100" r="80" strokeWidth="1.5" />
        <path d="M0 100h200M100 0v200" strokeWidth="1" opacity=".45" />
        <path className="sweep" d="M100 100V8" stroke="var(--signal)" strokeWidth="2.5" />
        <text x="100" y="134" textAnchor="middle" fontSize="98" fontFamily="var(--display)" fontWeight="600" fill="currentColor" stroke="none">2</text>
      </svg>
      <span className="pop"><Mark size={64} /></span>
    </button>
  );
}
