import { SEO } from "@/lib/seo";

import { SITE } from "@/lib/config";

export const metadata = {
  title: SEO.products.title,
  description: SEO.products.description,
  keywords: SEO.products.keywords,
  robots: { index: true, follow: true },
  alternates: { canonical: `${SITE.url}/products` },
};

export default function Layout({ children }) {
  return children;
}
