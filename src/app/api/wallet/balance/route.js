import { NextResponse } from "next/server";
import { adminDb, readBalance, setBalance, verifyCaller } from "@/lib/wallet";

// ---------------------------------------------------------------------------
// GET /api/wallet/balance
//
// Returns the signed-in user's OWN balance. The number is decrypted on the
// server, so the browser never sees an encrypted blob it could copy elsewhere,
// and nobody can read another user's balance.
// ---------------------------------------------------------------------------

export async function GET(request) {
  const caller = await verifyCaller(request);
  if (!caller) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const ctx = adminDb();
  if (!ctx) return NextResponse.json({ error: "server_unavailable" }, { status: 500 });

  try {
    const snap = await ctx.db.collection("users").doc(caller.uid).get();
    if (!snap.exists) return NextResponse.json({ balance: 0 });

    const data = snap.data() || {};

    // One-time migration: plain balance → encrypted field.
    if (!data.walletEnc) {
      const legacy = Math.round(Number(data.walletBalance) || 0);
      await setBalance(ctx.db, ctx.admin, caller.uid, legacy);
      return NextResponse.json({ balance: legacy, migrated: true });
    }

    return NextResponse.json({ balance: readBalance(data) });
  } catch (e) {
    console.error("balance GET error:", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
