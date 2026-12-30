import { ImageResponse } from "next/og";
import { copy } from "@/content/copy";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = copy.site.description;

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#080808", color: "#edebe2", padding: 72 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 40, letterSpacing: -2 }}>
          <div style={{ width: 12, height: 56, background: "#edebe2" }} />
          <div style={{ width: 12, height: 56, background: "#ff5633", marginRight: 8 }} />
          tailpop
        </div>
        <div style={{ display: "flex", fontSize: 112, letterSpacing: -6, lineHeight: 0.95, maxWidth: 1000 }}>{copy.home.hero.claim}</div>
        <div style={{ display: "flex", fontSize: 30, color: "#b5b3ac" }}>{copy.home.hero.label}</div>
      </div>
    ),
    size,
  );
}
