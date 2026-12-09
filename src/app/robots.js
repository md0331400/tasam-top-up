import { SITE } from "@/lib/config";

// robots.txt — generated at /robots.txt
//
// Public pages: crawlable.  Private/transactional pages: not indexed.
// The sitemap is advertised so crawlers find every game + product page.
export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/dashboard",
          "/checkout",
          "/order",
          "/orders",
          "/notifications",
          "/forgot-password",
          "/api/",
        ],
      },
      // Aggressive SEO scrapers — keep them off the private pages too.
      { userAgent: "GPTBot", allow: "/", disallow: ["/api/"] },
    ],
    // NOTE: `host` is a Yandex/Bing directive — Google flags it as an unknown
    // rule ("1 issue" in Search Console), so it is intentionally omitted.
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
