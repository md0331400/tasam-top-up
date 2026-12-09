"use client";

import { useEffect, useState } from "react";
import GameCard from "@/components/GameCard";
import Loader from "@/components/Loader";
import ErrorState from "@/components/ErrorState";
import { subscribeGames } from "@/lib/db";

/**
 * Games grid.
 *
 * `initialGames` comes from the SERVER (so the HTML already contains the game
 * cards for Google), then the live Firestore subscription takes over so an
 * admin adding/deactivating a game updates the page instantly.
 *
 * Design is unchanged: same .games-grid / .game-card markup as before.
 */
export default function GamesGrid({ initialGames = [] }) {
  const [games, setGames] = useState(initialGames.length ? initialGames : null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let unsub;
    try {
      unsub = subscribeGames(
        (list) => setGames(list),
        (err) => setError(err.message)
      );
    } catch (e) {
      setError(e.message);
    }
    return () => unsub && unsub();
  }, []);

  if (error) return <ErrorState message={error} retry={() => window.location.reload()} />;
  if (!games) return <Loader label="Loading games..." />;

  if (games.length === 0) {
    return (
      <div className="state-box">
        <div className="state-icon">🎮</div>
        <h3>No games yet</h3>
        <p>Games will appear here once the admin adds them.</p>
      </div>
    );
  }

  return (
    <div className="games-grid">
      {games.map((g) => (
        <GameCard key={g.id} game={g} />
      ))}
    </div>
  );
}
