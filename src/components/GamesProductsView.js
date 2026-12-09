"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ProductCard from "@/components/ProductCard";
import Loader from "@/components/Loader";
import ErrorState from "@/components/ErrorState";
import { subscribeProducts, subscribeGames } from "@/lib/db";

// Top Up flow (2 steps):
//   1) No ?game=  → only the GAME LIST (nothing else is shown)
//   2) ?game=id   → that game's name on top + its products listed below
//      If the game has no products → "No item available" (admin adds from panel).
//
// `initialGames` / `initialProducts` come from the SERVER so the first HTML
// already contains the game + package names for Google. Live Firestore
// subscriptions still take over right after mount, so nothing changes for
// the user (design and behaviour are identical to before).
export default function GamesProductsView({
  gameId = null,
  initialGames = [],
  initialProducts = [],
}) {
  const hasInitial = initialGames.length > 0 || initialProducts.length > 0;

  const [products, setProducts] = useState(hasInitial ? initialProducts : null);
  const [games, setGames] = useState(hasInitial ? initialGames : null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const unsubs = [];
    unsubs.push(
      subscribeProducts(
        (list) => setProducts(list),
        (err) => setError(err.message)
      )
    );
    unsubs.push(
      subscribeGames(
        (list) => setGames(list),
        (err) => setError(err.message)
      )
    );
    return () => unsubs.forEach((u) => u && u());
  }, []);

  const gamesSorted = useMemo(
    () => (games ? [...games].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)) : []),
    [games]
  );

  const selectedGame = useMemo(
    () => gamesSorted.find((g) => g.id === gameId) || null,
    [gamesSorted, gameId]
  );

  const productsForGame = (name) =>
    (products || []).filter(
      (p) => (p.game || "").trim().toLowerCase() === (name || "").trim().toLowerCase()
    );

  if (!products || !games) {
    if (error) {
      return (
        <div className="container section">
          <ErrorState message={error} />
        </div>
      );
    }
    return (
      <div className="container section">
        <Loader label="Loading games..." />
      </div>
    );
  }

  /* ---------------- STEP 2: a game is selected ---------------- */
  if (gameId) {
    if (!selectedGame) {
      return (
        <div className="container section">
          <div className="state-box">
            <div className="state-icon">🚫</div>
            <h3>Game not found</h3>
            <p>This game may have been removed or is inactive.</p>
            <Link href="/products" className="btn btn-primary" style={{ marginTop: 12 }}>← All Games</Link>
          </div>
        </div>
      );
    }

    const list = productsForGame(selectedGame.name);

    return (
      <div className="container section">
        <Link href="/products" className="topup-back">← All Games</Link>

        <div className="topup-game-head">
          <span className="topup-game-logo">
            {selectedGame.logoUrl || selectedGame.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={selectedGame.logoUrl || selectedGame.imageUrl} alt={selectedGame.name} />
            ) : (
              <span>{selectedGame.icon || "🎮"}</span>
            )}
          </span>
          <div>
            <h2 className="topup-game-title">{selectedGame.name}</h2>
            <span className="topup-game-sub">{list.length} item{list.length === 1 ? "" : "s"} available</span>
          </div>
        </div>

        {list.length === 0 ? (
          <NoItems />
        ) : (
          <div className="grid">
            {list.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ---------------- Direct Top Up: all games + their products ---------------- */
  return (
    <div className="container section">
      <div className="section-head">
        <span className="eyebrow">Top Up</span>
        <h2>All Games</h2>
      </div>

      {gamesSorted.length === 0 && (
        <div className="state-box">
          <div className="state-icon">🎮</div>
          <h3>No games yet</h3>
        </div>
      )}

      {gamesSorted.map((g) => {
        const list = productsForGame(g.name);
        return (
          <div key={g.id} className="category-block">
            <Link href={`/products?game=${encodeURIComponent(g.id)}`} className="game-header-link">
              <GameHeader game={g} count={list.length} />
            </Link>
            {list.length === 0 ? (
              <NoItems />
            ) : (
              <div className="grid">
                {list.map((p) => <ProductCard key={p.id} product={p} />)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// [small Game Logo] Game Name ─────── Items X
function GameHeader({ game, count }) {
  return (
    <div className="game-header">
      <span className="game-header-logo">
        {game.logoUrl || game.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={game.logoUrl || game.imageUrl} alt={game.name} />
        ) : (
          <span>{game.icon || "🎮"}</span>
        )}
      </span>
      <span className="game-header-name">{game.name}</span>
      <span className="game-header-line"></span>
      <span className="game-header-count">Items {count}</span>
    </div>
  );
}

// Empty placeholder shown when a game has no products yet
function NoItems() {
  return (
    <div className="no-items no-items-lg">
      <span className="no-items-icon">📦</span>
      <span>No item available</span>
      <small>এই গেমে এখনো কোনো প্যাকেজ যোগ করা হয়নি — শীঘ্রই আসছে।</small>
    </div>
  );
}

