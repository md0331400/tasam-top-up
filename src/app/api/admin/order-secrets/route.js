import { NextResponse } from "next/server";
import { adminDb, verifyCaller, isAdminCaller } from "@/lib/wallet";

// ---------------------------------------------------------------------------
// POST /api/admin/order-secrets   { orderId }
//
// ADMIN ONLY. Returns the decrypted game account password (+ contact info) so
// the admin APK can perform the top up.
//
// The customer can never reach this endpoint: the Firebase ID token must belong
// to a user whose `users/{uid}.role` is "admin".
// ---------------------------------------------------------------------------

export async function POST(request) {
  const caller = await verifyCaller(request);
  if (!caller) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isAdminCaller(caller)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const ctx = adminDb();
  if (!ctx) return NextResponse.json({ error: "server_unavailable" }, { status: 500 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const orderId = String(body?.orderId || "").trim();
  if (!orderId) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  try {
    const snap = await ctx.db.collection("orders").doc(orderId).get();
    if (!snap.exists) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const data = snap.data() || {};
    const { decryptText } = await import("@/lib/crypto");

    // Secrets may still sit in the legacy plain fields on very old orders
    // (before encryption) — support both.
    const dec = (encField, legacyField) => {
      const v = data[encField] ? decryptText(data[encField]) : "";
      return v || String(data[legacyField] || "");
    };

    // The single password that matters depends on the product's inputType:
    //   number_pass → gamePassword (Player ID + Password)
    //   user_pass   → loginPassword (User + Password)
    //   email_pass  → emailPassword (Email + Password)
    const inputType = String(data.inputType || "uid");
    const password = dec("gamePasswordEnc", "gamePassword");

    return NextResponse.json({
      orderId: data.orderId || "",
      inputType,
      gameUid: data.gameUid || "",
      gameName: data.gameName || "",
      gamePassword: password,
      loginPassword: dec("loginPasswordEnc", "loginPassword"),
      emailPassword: dec("emailPasswordEnc", "emailPassword"),
      contactEmail: dec("contactEmailEnc", "customerEmail"),
      contactPhone: dec("contactPhoneEnc", "customerPhone"),
    });
  } catch (e) {
    console.error("admin order-secrets error:", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
