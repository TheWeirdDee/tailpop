import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Prose } from "@/components/prose";
import { Page } from "@/components/ui";
import { copy } from "@/content/copy";
import { docs } from "@/content/docs";

interface Props {
  params: Promise<{ slug: string }>;
}

export const dynamicParams = false;
export const generateStaticParams = () => docs.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const doc = docs.find((d) => d.slug === slug);
  return { title: doc?.title, description: doc?.summary };
}

export default async function DocPage({ params }: Props) {
  const { slug } = await params;
  const at = docs.findIndex((d) => d.slug === slug);
  const doc = docs[at];
  if (!doc) notFound();
  const next = docs[at + 1];
  return (
    <Page title={doc.title} lede={doc.summary}>
      <div className="grid gap-12 lg:grid-cols-[13rem_1fr]">
        <nav aria-label={copy.docs.title} className="hidden content-start gap-1 lg:grid">
          {docs.map((d) => <Link key={d.slug} href={`/docs/${d.slug}`} aria-current={d.slug === slug ? "page" : undefined} className="py-1 text-[15px] text-ink3 no-underline hover:text-ink aria-[current]:text-ink">{d.title}</Link>)}
        </nav>
        <div>
          <Prose text={doc.body} />
          <p className="mt-12 flex gap-6"><Link href="/docs">{copy.docs.title}</Link>{next && <Link href={`/docs/${next.slug}`}>{next.title}</Link>}</p>
        </div>
      </div>
    </Page>
  );
}
