import { SEO } from "@/lib/seo";

import { SITE } from "@/lib/config";

export const metadata = {
  title: SEO.contact.title,
  description: SEO.contact.description,
  keywords: SEO.contact.keywords,
  robots: { index: true, follow: true },
  alternates: { canonical: `${SITE.url}/contact` },
};

export default function Layout({ children }) {
  return children;
}
