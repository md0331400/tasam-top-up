import { SEO } from "@/lib/seo";

import { SITE } from "@/lib/config";

export const metadata = {
  title: SEO.register.title,
  description: SEO.register.description,
  keywords: SEO.register.keywords,
  robots: { index: false, follow: true },
  alternates: { canonical: `${SITE.url}/register` },
};

export default function Layout({ children }) {
  return children;
}
