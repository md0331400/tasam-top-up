import Link from "next/link";
import GamesGrid from "@/components/GamesGrid";
import FaqSection from "@/components/FaqSection";
import HeroTagline from "@/components/HeroTagline";
import { getGamesServer, CATALOGUE_REVALIDATE } from "@/lib/serverCatalog";
import { BRAND } from "@/lib/config";

// Server-rendered (ISR) → the first HTML Google receives already contains the
// real game list, brand copy and FAQ text. Live updates still come from
// Firestore inside <GamesGrid />, so nothing behaves differently for users.
export const revalidate = CATALOGUE_REVALIDATE;

export const metadata = {
  alternates: { canonical: "https://gametopupbd.vercel.app" },
};

export default async function Home() {
  const games = await getGamesServer();

  return (
    <>
      {/* HERO */}
      <section className="hero">
        <div className="container">
          <span className="hero-kicker">⚡ Fastest Top Up in Bangladesh</span>
          <h1>Game Top Up Made Simple</h1>
          <HeroTagline suffix="— ফ্রি ফায়ার ডায়মন্ড টপ আপ এখন এক জায়গায়। bKash, Nagad, Rocket & Wallet দিয়ে পেমেন্ট করুন, সাথে সাথে ডেলিভারি।" />
          <div className="hero-cta">
            <a href="#games" className="btn btn-accent">🎮 Choose Game</a>
          </div>
          <div className="hero-stats">
            <div className="hero-stat"><div className="num">24/7</div><div className="lbl">Support</div></div>
            <div className="hero-stat"><div className="num">Instant</div><div className="lbl">Delivery</div></div>
            <div className="hero-stat"><div className="num">100%</div><div className="lbl">Secure</div></div>
          </div>

          {/* FEATURE BAR — integrated into the dark hero (translucent badges) */}
          <div className="hero-features">
            <span className="hero-feature"><span className="si">⚡</span> Instant Delivery</span>
            <span className="hero-feature"><span className="si">🔒</span> 100% Secure</span>
            <span className="hero-feature"><span className="si">🕒</span> 24/7 Support</span>
            <span className="hero-feature"><span className="si">💰</span> Best Price</span>
            <span className="hero-feature"><span className="si">💳</span> bKash · Nagad · Rocket</span>
          </div>
        </div>
      </section>

      {/* GAMES — server-rendered list + live updates */}
      <section className="section" id="games">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Choose Your Game</span>
            <h2>Select a Game to Top Up</h2>
            <p>আপনার পছন্দের গেম বেছে নিন</p>
          </div>

          <GamesGrid initialGames={games} />

          {/* Crawlable internal links (Google reads these even before JS) */}
          {games.length > 0 && (
            <noscript>
              <ul>
                {games.map((g) => (
                  <li key={g.id}>
                    <a href={`/products?game=${encodeURIComponent(g.id)}`}>{g.name} Top Up</a>
                  </li>
                ))}
              </ul>
            </noscript>
          )}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="section" style={{ background: "#fff" }}>
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">How It Works</span>
            <h2>৩টি সহজ ধাপে টপ আপ</h2>
          </div>
          <div className="steps">
            <div className="step">
              <div className="step-num">1</div>
              <h4>গেম বাছুন</h4>
              <p>আপনার পছন্দের গেম নির্বাচন করুন</p>
            </div>
            <div className="step">
              <div className="step-num">2</div>
              <h4>UID দিন ও পেমেন্ট করুন</h4>
              <p>গেম UID লিখে bKash/Nagad/Rocket-এ পেমেন্ট করুন</p>
            </div>
            <div className="step">
              <div className="step-num">3</div>
              <h4>ডেলিভারি নিন</h4>
              <p>ডায়মন্ড সাথে সাথে আপনার অ্যাকাউন্টে</p>
            </div>
          </div>

          {/* SEO copy block — real content Google can read */}
          <div className="seo-copy">
            <h3>Why {BRAND.name}?</h3>
            <p>
              {BRAND.name} is Bangladesh&apos;s trusted game top up platform. Buy Free Fire
              diamonds, PUBG Mobile UC, Mobile Legends diamonds and eFootball coins with
              bKash, Nagad, Rocket or your wallet balance — delivered in minutes, 24/7
              support, best price guaranteed.
            </p>
            <p>
              {BRAND.name}-তে আপনি পাবেন সবচেয়ে কম দামে ফ্রি ফায়ার ডায়মন্ড, পাবজি ইউসি,
              মোবাইল লেজেন্ডস ডায়মন্ড ও ইফুটবল কয়েন। bKash, Nagad, Rocket বা ওয়ালেট দিয়ে
              পেমেন্ট করুন — কয়েক মিনিটেই ডেলিভারি।
            </p>
          </div>
        </div>
      </section>

      {/* FAQ — high-intent SEO content + FAQPage JSON-LD */}
      <FaqSection />
    </>
  );
}
