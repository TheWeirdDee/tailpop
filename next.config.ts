import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const audio = ["./node_modules/ffmpeg-static/ffmpeg", "./node_modules/ffprobe-static/bin/linux/x64/ffprobe"];
const otherPlatforms = [
  "./node_modules/ffprobe-static/bin/darwin/**",
  "./node_modules/ffprobe-static/bin/win32/**",
  "./node_modules/ffprobe-static/bin/linux/ia32/**",
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  /** The commit this build was made from, passed in by the deploy command. */
  env: { TAILPOP_COMMIT: process.env.TAILPOP_COMMIT ?? "" },
  serverExternalPackages: ["ffmpeg-static", "ffprobe-static"],
  outputFileTracingIncludes: { "/.well-known/workflow/**": audio },
  outputFileTracingExcludes: { "/**": otherPlatforms },
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/icon.svg" }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default withWorkflow(nextConfig);
