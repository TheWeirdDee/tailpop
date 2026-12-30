"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { copy } from "@/content/copy";
import { Mark } from "./brand";

function Theme() {
  return (
    <button
      type="button"
      className="btn btn-sm"
      aria-label={copy.nav.theme}
      title={copy.nav.theme}
      onClick={() => {
        const root = document.documentElement;
        const next = root.dataset.theme === "light" ? "dark" : "light";
        root.dataset.theme = next;
        try {
          localStorage.setItem("theme", next);
        } catch {
          return;
        }
      }}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M8 2v12a6 6 0 0 0 0-12Z" fill="currentColor" /></svg>
    </button>
  );
}

export function Nav() {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const { nav } = copy;
  const here = (href: string) => (path === href || path.startsWith(`${href}/`) ? "page" : undefined);
  const close = () => menu.current?.removeAttribute("open");
  const links = (items: readonly (readonly [string, string])[]) =>
    items.map(([href, text]) => <Link key={href} href={href} aria-current={here(href)} onClick={close}>{text}</Link>);
  return (
    <header className="nav">
      <div className="wrap">
        <Link href="/" className="brand"><Mark />tailpop</Link>
        <nav className="hidden! md:flex!" aria-label={nav.product}>{links(nav.main)}</nav>
        <details ref={menu} className="ml-auto md:ml-0" onKeyDown={(e) => e.key === "Escape" && close()}>
          <summary className="btn btn-sm"><span className="md:hidden">{nav.menu}</span><span className="hidden md:inline">{nav.more}</span></summary>
          <div className="menu"><div className="grid md:hidden">{links(nav.main)}</div>{links(nav.inside_)}</div>
        </details>
        <Theme />
      </div>
    </header>
  );
}
