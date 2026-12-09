import { getAdmin } from "./admin";

// ---------------------------------------------------------------------------
// SERVER-side catalogue loader (Firebase Admin SDK).
//
// The Home / Top Up pages are rendered on the server so the FIRST HTML that
// Google (and the customer) receives already contains the game names, the
// package lists, prices and FAQ text. That is what makes the site indexable
// and rankable — a client-rendered page shows Google almost nothing.
//
// ISR: results are cached for 5 minutes (revalidate), so the page stays fast
// and Firestore is not hit on every request. The client keeps its live
// Firestore subscriptions on top, so admin edits still appear instantly.
// ---------------------------------------------------------------------------

export const CATALOGUE_REVALIDATE = 300; // seconds

function toMillis(ts) {
  try {
    if (!ts) return 0;
    if (typeof ts.toMillis === "function") return ts.toMillis();
    if (typeof ts.seconds === "number") return ts.seconds * 1000;
    return new Date(ts).getTime() || 0;
  } catch (_) {
    return 0;
  }
}

function mapGame(doc) {
  const d = doc.data() || {};
  return {
    id: doc.id,
    name: d.name || "",
    logoUrl: d.logoUrl || "",
    imageUrl: d.imageUrl || "",
    icon: d.icon || "",
    isActive: d.isActive !== false,
    sortOrder: Number(d.sortOrder) || 0,
  };
}

function mapProduct(doc) {
  const d = doc.data() || {};
  return {
    id: doc.id,
    name: d.name || "",
    game: d.game || "",
    price: Number(d.price) || 0,
    diamondAmount: Number(d.diamondAmount) || 0,
    icon: d.icon || "",
    imageUrl: d.imageUrl || "",
    isActive: d.isActive !== false,
    soldOut: !!d.soldOut,
    sortOrder: Number(d.sortOrder) || 0,
    inputType: d.inputType || "uid",
  };
}

/** All active games, sorted like the client does. */
export async function getGamesServer() {
  try {
    const admin = getAdmin();
    if (!admin) return [];
    const snap = await admin.firestore().collection("games").get();
    return snap.docs
      .map(mapGame)
      .filter((g) => g.isActive)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  } catch (e) {
    return [];
  }
}

/** All active products (not sold out), sorted by sortOrder then price. */
export async function getProductsServer() {
  try {
    const admin = getAdmin();
    if (!admin) return [];
    const snap = await admin.firestore().collection("products").get();
    return snap.docs
      .map(mapProduct)
      .filter((p) => p.isActive)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.price - b.price);
  } catch (e) {
    return [];
  }
}

/** Games + products in one round-trip (Home / Top Up). */
export async function getCatalogueServer() {
  const [games, products] = await Promise.all([getGamesServer(), getProductsServer()]);
  return { games, products };
}

/** One product by id (product detail page). */
export async function getProductServer(id) {
  try {
    const admin = getAdmin();
    if (!admin) return null;
    const snap = await admin.firestore().collection("products").doc(id).get();
    if (!snap.exists) return null;
    return mapProduct(snap);
  } catch (e) {
    return null;
  }
}

export { mapGame, mapProduct };
