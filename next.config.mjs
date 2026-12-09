/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // ---------------------------------------------------------------------
  // SEO friendly security headers (no redirects: gametopupbd.vercel.app is
  // now the ONLY domain — the old one is deleted).
  // ---------------------------------------------------------------------
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      {
        // Long cache for the static brand assets (logo / icons / banner).
        source: "/:file(logo.png|icon-192.png|icon-512.png|apple-touch-icon.png|og-banner.png|favicon.ico|favicon.svg)",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default nextConfig;
