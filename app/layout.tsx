import type { Metadata } from "next";
import type { ReactNode } from "react";
import { copy } from "@/content/copy";
import "./globals.css";

export const metadata: Metadata = {
  title: copy.site.name,
  description: copy.site.description,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
