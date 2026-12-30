import type { Metadata, Viewport } from "next";
import { Geist, IBM_Plex_Mono, Noto_Sans, Space_Grotesk } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { Nav } from "@/components/nav";
import { copy } from "@/content/copy";
import { site } from "@/config/site";
import "./globals.css";

const display = Space_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--display" });
const sans = Geist({ subsets: ["latin", "latin-ext"], variable: "--sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--mono" });
/** Carries every under-dot and tone mark used in Yoruba and the hooked letters in Hausa. */
const lang = Noto_Sans({ subsets: ["latin", "latin-ext", "vietnamese"], variable: "--lang" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${copy.site.name}: ${copy.home.hero.label}`, template: `%s | ${copy.site.name}` },
  description: copy.site.description,
  openGraph: { title: copy.site.name, description: copy.site.description, type: "website", url: "/" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: [{ color: "#080808" }], width: "device-width", initialScale: 1 };

const theme = `try{var t=localStorage.getItem("theme");if(t)document.documentElement.dataset.theme=t;if(location.pathname==="/"&&!localStorage.getItem("seen")&&!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("intro")}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  const { nav } = copy;
  const commit = process.env.TAILPOP_COMMIT;
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable} ${lang.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: theme }} />
        <a className="skip" href="#main">{nav.skip}</a>
        <Nav />
        <main id="main">{children}</main>
        <footer className="foot">
          <div className="wrap">
            <div className="grid gap-10 sm:grid-cols-3">
              {([[nav.product, nav.main], [nav.inside, nav.inside_]] as const).map(([title, links]) => (
                <nav key={title} aria-label={title}>
                  <h2>{title}</h2>
                  <ul>{links.map(([href, text]) => <li key={href}><Link href={href}>{text}</Link></li>)}</ul>
                </nav>
              ))}
              <nav aria-label={nav.project}>
                <h2>{nav.project}</h2>
                <ul>
                  <li><a href={site.repo}>{nav.source}</a></li>
                  <li><a href="/llms.txt">{nav.llms}</a></li>
                  {commit && <li><a href={`${site.repo}/commit/${commit}`}>{nav.version(commit.slice(0, 7))}</a></li>}
                </ul>
              </nav>
            </div>
            <Link href="/" className="word block" aria-label={copy.site.name}>tailpop</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
