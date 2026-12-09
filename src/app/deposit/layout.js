import { SEO } from "@/lib/seo";

import { SITE } from "@/lib/config";

export const metadata = {
  title: SEO.deposit.title,
  description: SEO.deposit.description,
  keywords: SEO.deposit.keywords,
  robots: { index: false, follow: true },
  alternates: { canonical: `${SITE.url}/deposit` },
};

export default function Layout({ children }) {
  return children;
}
