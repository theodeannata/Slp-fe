import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host
  : "*.supabase.co";

const apiUrlRaw = process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || "";
let prodApiOrigin = "https://*.vercel.app";
if (apiUrlRaw) {
  try {
    prodApiOrigin = new URL(apiUrlRaw).origin;
  } catch {
    prodApiOrigin = "https://*.vercel.app";
  }
}

// ---------------------------------------------------------------------------
// Content Security Policy
//
// Two directives differ between environments:
//
//  script-src
//    DEV:  includes 'unsafe-eval' — React needs eval() for dev-mode features
//          (error overlays, source map reconstruction, Fast Refresh)
//    PROD: 'unsafe-eval' removed — React never uses eval() in production
//
//  connect-src
//    DEV:  allows http://127.0.0.1:8000 and http://localhost:8000
//          so the frontend can reach the local FastAPI backend
//    PROD: allows the configured API origin (falls back to https://*.vercel.app)
//          local addresses are blocked
//
// All other directives are identical in both environments.
// ---------------------------------------------------------------------------
const csp = [
  "default-src 'self'",
  isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com" // DEV only: React needs eval()
    : "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",              // PROD: no eval()
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  isDev
    ? `connect-src 'self' https://${supabaseHost} wss://${supabaseHost} https://challenges.cloudflare.com http://127.0.0.1:8000 http://localhost:8000` // DEV: local backend
    : `connect-src 'self' https://${supabaseHost} wss://${supabaseHost} https://challenges.cloudflare.com ${prodApiOrigin}`,                             // PROD: configured backend
  "font-src 'self' data:",
  "frame-src https://challenges.cloudflare.com",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "Content-Security-Policy", value: csp },
        ],
      },
    ];
  },
};

export default nextConfig;
