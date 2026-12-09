import { SITE } from "@/lib/config";

// ---------------------------------------------------------------------------
// sitemap.xml for https://gametopupbd.vercel.app
//
//   • Static public routes (home, top up, login, register, deposit, contact)
//   • Per-game landing pages   (/products?game=<id>)  ← real search traffic
//   • Dynamic product pages    (/products/[id])       from Firestore
//
// Google Search Console only needs ONE submission:
//   https://gametopupbd.vercel.app/sitemap.xml
// ---------------------------------------------------------------------------

const STATIC_ROUTES = [
  { route: "", changeFrequency: "daily", priority: 1.0 },
  { route: "/products", changeFrequency: "daily", priority: 0.95 },
  { route: "/deposit", changeFrequency: "weekly", priority: 0.8 },
  { route: "/login", changeFrequency: "monthly", priority: 0.5 },
  { route: "/register", changeFrequency: "monthly", priority: 0.5 },
  { route: "/contact", changeFrequency: "monthly", priority: 0.6 },
];

async function getFirestoreEntries() {
  try {
    const { getAdmin } = await import("@/lib/admin");
    const admin = getAdmin();
    if (!admin) return [];
    const db = admin.firestore();

    const entries = [];

    // ---- games (each game is a landing page: /products?game=ID) ----
    try {
      const gamesSnap = await db.collection("games").where("isActive", "==", true).get();
      gamesSnap.forEach((doc) => {
        const g = doc.data() || {};
        const name = String(g.name || "").trim();
        entries.push({
          url: `${SITE.url}/products?game=${encodeURIComponent(doc.id)}`,
          lastModified: new Date(),
          changeFrequency: "weekly",
          priority: 0.85,
          ...(name ? { title: name } : {}),
        });
      });
    } catch (_) { /* ignore */ }

    // ---- products ----
    try {
      const productsSnap = await db.collection("products").where("isActive", "==", true).get();
      productsSnap.forEach((doc) => {
        const p = doc.data() || {};
        entries.push({
          url: `${SITE.url}/products/${doc.id}`,
          lastModified: new Date(),
          changeFrequency: "daily",
          priority: 0.7,
          ...(p.name ? { title: String(p.name) } : {}),
        });
      });
    } catch (_) { /* ignore */ }

    return entries;
  } catch (e) {
    // Firestore unavailable / credentials missing → static routes only.
    return [];
  }
}

export default async function sitemap() {
  const base = SITE.url;
  const now = new Date();

  const staticEntries = STATIC_ROUTES.map((r) => ({
    url: `${base}${r.route}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));

  const dynamicEntries = await getFirestoreEntries();

  return [...staticEntries, ...dynamicEntries];
}
