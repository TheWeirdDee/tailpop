import type { ReactNode } from "react";

/** Draws the small set of blocks the docs use. */
export function Prose({ text }: { text: string }) {
  const parts = text.split(/(```[\s\S]*?```)/).flatMap((part): ReactNode[] => {
    if (part.startsWith("```")) return [<pre key={part} tabIndex={0} className="mono overflow-x-auto border border-soft bg-s1 p-4 text-sm">{part.slice(3, -3).trim()}</pre>]; // NOSONAR: Safari only lets the keyboard scroll a box that can take focus.
    return part.split(/\n{2,}/).filter((b) => b.trim()).flatMap((block) => {
      const rows = block.trim().split("\n");
      const heading = rows[0]?.startsWith("## ") ? rows.shift()?.slice(3) : null;
      const bullets = rows.filter((r) => r.startsWith("- "));
      const plain = rows.filter((r) => !r.startsWith("- ")).join(" ");
      return [
        heading && <h2 key={`h${heading}`} className="pt-4 text-2xl">{heading}</h2>,
        plain && <p key={plain}>{plain}</p>,
        bullets.length > 0 && <ul key={bullets[0]} className="grid gap-2">{bullets.map((b) => <li key={b} className="grid grid-cols-[1rem_1fr] before:text-signaltext before:content-['–']">{b.slice(2)}</li>)}</ul>,
      ];
    });
  });
  return <div className="grid max-w-[68ch] gap-5 text-[17px]">{parts}</div>;
}
