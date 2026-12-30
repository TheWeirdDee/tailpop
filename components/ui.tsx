import Link from "next/link";
import type { ReactNode } from "react";

export const Page = ({ title, lede, aside, children }: { title: string; lede?: ReactNode; aside?: ReactNode; children: ReactNode }) => (
  <div className="wrap page">
    <header className="flex flex-wrap items-end justify-between gap-6">
      <div className="min-w-0">
        <h1>{title}</h1>
        {lede && <div className="lede">{lede}</div>}
      </div>
      {aside}
    </header>
    <div className="stack">{children}</div>
  </div>
);

export const Section = ({ title, note, children, id }: { title: string; note?: ReactNode; children: ReactNode; id?: string }) => (
  <section id={id}>
    <h2 className="section-title">{title}</h2>
    {note && <p className="hint -mt-2 mb-4 max-w-[70ch]">{note}</p>}
    {children}
  </section>
);

type Cell = ReactNode;
/** Columns named in `num` hold figures and line up on the right. */
export function Table({ head, rows, num = [], label }: { head: readonly string[]; rows: Cell[][]; num?: number[]; label: string }) {
  return (
    <div className="table-wrap" role="region" aria-label={label} tabIndex={0}>{/* NOSONAR: Safari only lets the keyboard scroll a box that can take focus. */}
      <table>
        <thead>
          <tr>{head.map((h, i) => <th key={i} scope="col" className={num.includes(i) ? "num" : undefined}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, y) => (
            <tr key={y}>{r.map((c, x) => <td key={x} className={num.includes(x) ? "num" : undefined}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Tabs = ({ label, items }: { label: string; items: { href: string; text: ReactNode; on: boolean }[] }) => (
  <nav className="tabs" aria-label={label}>
    {items.map((i) => <Link key={i.href} href={i.href} scroll={false} aria-current={i.on ? "page" : undefined}>{i.text}</Link>)}
  </nav>
);

export const Notice = ({ children }: { children: ReactNode }) => <p className="panel text-lg text-ink2">{children}</p>;

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const minute = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const second = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });
export const date = (at: string) => day.format(new Date(at));
export const dateTime = (at: string) => `${minute.format(new Date(at))} UTC`;
export const time = (at: string) => second.format(new Date(at));
export const usd = (n: number) => (n === 0 ? "$0" : `$${n.toFixed(n < 0.01 ? 5 : 3)}`);
export const span = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
