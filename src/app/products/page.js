import GamesProductsView from "@/components/GamesProductsView";
import { getCatalogueServer, CATALOGUE_REVALIDATE } from "@/lib/serverCatalog";
import { SITE } from "@/lib/config";

// Server-rendered (ISR) version of the Top Up page.
// The first HTML already contains every game name and package (price included)
// so Google can index them; the client then keeps the live Firestore updates.
export const revalidate = CATALOGUE_REVALIDATE;

export default async function ProductsPage({ searchParams }) {
  const gameId = typeof searchParams?.game === "string" ? searchParams.game : null;
  const { games, products } = await getCatalogueServer();

  return (
    <GamesProductsView
      gameId={gameId}
      initialGames={games}
      initialProducts={products}
    />
  );
}

export async function generateMetadata({ searchParams }) {
  const gameId = typeof searchParams?.game === "string" ? searchParams.game : null;
  if (!gameId) return {};

  const { games } = await getCatalogueServer();
  const game = games.find((g) => g.id === gameId);
  if (!game) return {};

  const title = `${game.name} Top Up — Best Price in Bangladesh | ${SITE.name}`;
  const description = `Buy ${game.name} top up in Bangladesh at the best price. Instant delivery, bKash / Nagad / Rocket / wallet payment, 24/7 support.`;
  return {
    title,
    description,
    alternates: { canonical: `${SITE.url}/products?game=${encodeURIComponent(gameId)}` },
    openGraph: {
      type: "website",
      siteName: SITE.name,
      title,
      description,
      url: `${SITE.url}/products?game=${encodeURIComponent(gameId)}`,
      images: [{ url: `${SITE.url}/og-banner.png`, width: 1200, height: 630 }],
    },
  };
}
