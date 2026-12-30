import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/ui";
import { site } from "@/config/site";
import { copy } from "@/content/copy";
import { docs } from "@/content/docs";

export const metadata: Metadata = { title: copy.docs.title };

export default function Docs() {
  return (
    <Page title={copy.docs.title} lede={<>{copy.docs.lede} <a href={`${site.repo}#limits`}>{copy.docs.limits}</a>.</>}>
      <ul className="border-t border-line">
        {docs.map((d) => (
          <li key={d.slug} className="border-b border-soft">
            <Link href={`/docs/${d.slug}`} className="grid gap-1 py-4 no-underline hover:bg-s1 md:grid-cols-[18rem_1fr]">
              <span className="font-display text-xl">{d.title}</span><span className="text-ink2">{d.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}
