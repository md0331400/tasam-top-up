import ProductDetail from "@/components/ProductDetail";
import { getProductServer, CATALOGUE_REVALIDATE } from "@/lib/serverCatalog";
import { SITE } from "@/lib/config";
import { formatMoney } from "@/lib/utils";

export const revalidate = CATALOGUE_REVALIDATE;

export async function generateMetadata({ params }) {
  const product = await getProductServer(params.id);
  if (!product) return {};

  const title = `${product.name} — ${product.game} Top Up | ${SITE.name}`;
  const description =
    product.description ||
    `Buy ${product.name} (${product.game}) for ${formatMoney(product.price)} in Bangladesh. Instant delivery, bKash / Nagad / Rocket / wallet payment, 24/7 support.`;

  return {
    title,
    description,
    alternates: { canonical: `${SITE.url}/products/${params.id}` },
    openGraph: {
      type: "website",
      siteName: SITE.name,
      title,
      description,
      url: `${SITE.url}/products/${params.id}`,
      images: [{ url: `${SITE.url}/og-banner.png`, width: 1200, height: 630 }],
    },
  };
}

// Breadcrumb + Product structured data (rich result in Google).
function StructuredData({ product }) {
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE.url },
      { "@type": "ListItem", position: 2, name: "Top Up", item: `${SITE.url}/products` },
      { "@type": "ListItem", position: 3, name: product.name, item: `${SITE.url}/products/${product.id}` },
    ],
  };

  const offer = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || `${product.name} — ${product.game} top up`,
    brand: { "@type": "Brand", name: product.game || SITE.name },
    category: "Game Top Up",
    offers: {
      "@type": "Offer",
      price: product.price,
      priceCurrency: "BDT",
      availability: product.soldOut
        ? "https://schema.org/OutOfStock"
        : "https://schema.org/InStock",
      url: `${SITE.url}/products/${product.id}`,
      seller: { "@type": "Organization", name: SITE.name },
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(offer) }}
      />
    </>
  );
}

export default async function ProductDetailPage({ params }) {
  const product = await getProductServer(params.id);

  return (
    <>
      {product ? <StructuredData product={product} /> : null}
      <ProductDetail id={params.id} initialProduct={product} />
    </>
  );
}
