import { SEO } from "@/lib/seo";

import { SITE } from "@/lib/config";

export const metadata = {
  title: SEO.login.title,
  description: SEO.login.description,
  keywords: SEO.login.keywords,
  robots: { index: false, follow: true },
  alternates: { canonical: `${SITE.url}/login` },
};

export default function Layout({ children }) {
  return children;
}
