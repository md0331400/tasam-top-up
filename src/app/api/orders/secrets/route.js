import { NextResponse } from "next/server";
import { adminDb, readBalance, verifyCaller } from "@/lib/wallet";

// ---------------------------------------------------------------------------
// POST /api/orders/secrets   { orderId }
//
// Returns the DECRYPTED contact email / phone of an order.
//
// Who may read:
//   • the order's OWNER (their own email + phone, so their profile page works)
//   • an admin  (role == "admin")
// Who may NEVER read here: the game account password. That is only released to
// an admin through /api/admin/order-secrets, so a customer can never see the
// password they typed once the order is placed.
// ---------------------------------------------------------------------------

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

  const orderId = String(body?.orderId || "").trim();
  if (!orderId) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  try {
    const { admin } = ctx;
    const snap = await ctx.db.collection("orders").doc(orderId).get();
    if (!snap.exists) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const data = snap.data() || {};
    const isOwner = data.userId === caller.uid;
    const isAdmin = caller.role === "admin";
    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const { decryptText } = await import("@/lib/crypto");
    return NextResponse.json({
      contactEmail: decryptText(data.contactEmailEnc || ""),
      contactPhone: decryptText(data.contactPhoneEnc || ""),
    });
  } catch (e) {
    console.error("order secrets error:", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
