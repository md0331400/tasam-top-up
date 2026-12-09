import { SEO } from "@/lib/seo";
import { SITE } from "@/lib/config";

export const metadata = {
  title: SEO.productDetail.title,
  description: SEO.productDetail.description,
  keywords: SEO.productDetail.keywords,
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
  openGraph: {
    type: "website",
    siteName: SITE.name,
    title: SEO.productDetail.title,
    description: SEO.productDetail.description,
    url: `${SITE.url}/products`,
    images: [{ url: `${SITE.url}/og-banner.png`, width: 1200, height: 630 }],
  },
  alternates: { canonical: `${SITE.url}/products` },
};

export default function Layout({ children }) {
  return children;
}
