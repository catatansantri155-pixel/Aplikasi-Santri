import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Secara eksplisit khusus build staging lokal. Produksi memakai CSP asli.
function originSupabaseLokal(): string {
  if (process.env.SANTRI_STAGING_LOCAL !== "1") return "";
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    !url.port || url.username || url.password ||
    url.pathname !== "/" || url.search || url.hash
  ) throw new Error("SANTRI_STAGING_LOCAL hanya boleh memakai URL Supabase loopback.");
  return url.origin;
}
const originLokal = originSupabaseLokal();
const tambahanImg = originLokal ? ` ${originLokal}` : "";
const tambahanConnect = originLokal ? ` ${originLokal} ${originLokal.replace(/^http:/, "ws:")}` : "";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value:
              `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.supabase.co${tambahanImg}; connect-src 'self' https://*.supabase.co wss://*.supabase.co${tambahanConnect}; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`,
          },
        ],
      },
      ...["/konfirmasi-email", "/atur-sandi", "/lupa-sandi"].map((source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      })),
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;

// Menyelaraskan `next dev` lokal dengan runtime Cloudflare (binding dsb.)
// sesuai pola resmi OpenNext. Tidak berpengaruh pada build produksi.
initOpenNextCloudflareForDev();
