import { NextResponse } from "next/server";
import { normalizeInputType, needsSecret } from "@/lib/orderFields";
import {
  adminDb,
  readBalance,
  setBalance,
  verifyCaller,
  encryptedOrderFields,
} from "@/lib/wallet";

// ---------------------------------------------------------------------------
// POST /api/orders/place
//
// Creates an order SERVER-SIDE so that:
//   • the price is read from Firestore (the client cannot change it)
//   • the wallet balance is checked and debited against the encrypted field
//   • the game password / contact email / contact phone are encrypted BEFORE
//     they are written — the plain values never touch Firestore
//   • the plain password is returned once to the caller only if it was a
//     wallet payment (unused), so nothing sensitive is echoed back
//
// Body: { productId, gameUid, gamePassword, paymentMethod, paymentTrxId,
//         paymentNumber, senderNumber }
// ---------------------------------------------------------------------------

/** Fallback: the game's default checkout field set (products.inputType wins). */
async function gameInputType(db, gameName) {
  try {
    const snap = await db
      .collection("games")
      .where("name", "==", String(gameName || ""))
      .limit(1)
      .get();
    if (!snap.empty) return snap.docs[0].get("inputType") || "uid";
  } catch (_) { /* ignore */ }
  return "uid";
}

function orderNumber() {
  const seq = String(Date.now()).slice(-6);
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `TTB-${seq}${rand}`;
}

export async function POST(request) {
  const caller = await verifyCaller(request);
  if (!caller) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const ctx = adminDb();
  if (!ctx) return NextResponse.json({ error: "server_unavailable" }, { status: 500 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const { db, admin } = ctx;
  const productId = String(body?.productId || "").trim();
  const gameUid = String(body?.gameUid || "").trim();
  const gamePassword = String(body?.gamePassword || "").trim();
  const loginPassword = String(body?.loginPassword || "").trim();
  const emailPassword = String(body?.emailPassword || "").trim();
  const gameName = String(body?.gameName || "").trim();
  const method = String(body?.paymentMethod || "").trim();
  const trxId = String(body?.paymentTrxId || "").trim();
  const senderNumber = String(body?.senderNumber || "").trim();
  const paymentNumber = String(body?.paymentNumber || "").trim();

  if (!productId || !gameUid || !method) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  try {
    // ---------- 1. Authoritative product ----------
    const pSnap = await db.collection("products").doc(productId).get();
    if (!pSnap.exists) return NextResponse.json({ error: "product_unavailable" });
    const product = pSnap.data() || {};
    if (product.isActive === false) return NextResponse.json({ error: "product_unavailable" });

    const price = Math.round(Number(product.price) || 0);
    const inputType = normalizeInputType(
      product.inputType || (await gameInputType(db, product.game))
    );

    // Which secret does this package need? (all of them are encrypted below)
    const secretValue =
      inputType === "number_pass"
        ? gamePassword
        : inputType === "user_pass"
        ? loginPassword
        : inputType === "email_pass"
        ? emailPassword
        : "";

    if (needsSecret(inputType) && !secretValue) {
      return NextResponse.json({ error: "password_required" }, { status: 400 });
    }
    if (method !== "wallet" && !trxId) {
      return NextResponse.json({ error: "trx_required" }, { status: 400 });
    }

    // ---------- 2. Customer profile (for name/contact) ----------
    const uSnap = await db.collection("users").doc(caller.uid).get();
    const userData = uSnap.exists ? uSnap.data() || {} : {};
    const contactEmail = String(userData.email || "");
    const contactPhone = String(userData.phone || "");
    const customerName = String(userData.name || "Customer");

    // ---------- 3. Wallet debit (encrypted balance) ----------
    let walletAfter = null;
    if (method === "wallet") {
      const balance = readBalance(userData);
      if (balance < price) {
        return NextResponse.json(
          { error: "insufficient_balance", balance, required: price }
        );
      }
      walletAfter = await setBalance(db, admin, caller.uid, balance - price);
    }

    // ---------- 4. Create the order with ENCRYPTED secrets ----------
    const orderId = orderNumber();
    const enc = encryptedOrderFields({
      gamePassword,
      loginPassword,
      emailPassword,
      contactEmail,
      contactPhone,
    });

    const doc = {
      orderId,
      userId: caller.uid,
      customerName,
      // Plain contact fields are intentionally left empty (encrypted ones used).
      customerEmail: "",
      customerPhone: "",
      senderNumber: method === "wallet" ? "" : senderNumber,
      gameUid,
      gameName, // in-game name the customer typed (never a secret)
      inputType,
      productId,
      productName: product.name || "",
      diamondAmount: Number(product.diamondAmount) || 0,
      game: product.game || "Free Fire",
      amount: price,
      status: "pending",
      paymentMethod: method,
      paymentTrxId: method === "wallet" ? "" : trxId,
      paymentNumber: method === "wallet" ? "" : paymentNumber,
      ...enc,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    const ref = await db.collection("orders").add(doc);

    // ---------- 5. Wallet purchase log ----------
    if (method === "wallet") {
      try {
        await db.collection("transactions").add({
          userId: caller.uid,
          type: "purchase",
          amount: price,
          status: "completed",
          description: `Order ${orderId} — ${product.name || ""}`,
          orderId,
          number: contactPhone,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      } catch (_) { /* non-fatal */ }

      try {
        await db.collection("users").doc(caller.uid).set(
          { totalSpent: admin.firestore.FieldValue.increment(price) },
          { merge: true }
        );
      } catch (_) { /* non-fatal */ }
    }

    // ---------- 6. Push to admin devices ----------
    try {
      const origin = new URL(request.url).origin;
      await fetch(`${origin}/api/notify-admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "order", id: ref.id }),
      });
    } catch (_) { /* non-fatal */ }

    return NextResponse.json({
      id: ref.id,
      orderId,
      status: "pending",
      amount: price,
      walletBalance: walletAfter,
    });
  } catch (e) {
    if (e?.code === "insufficient_balance") {
      return NextResponse.json({
        error: "insufficient_balance",
        balance: e.balance,
        required: price,
      });
    }
    console.error("place order error:", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
