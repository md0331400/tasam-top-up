import { NextResponse } from "next/server";
import { adminDb, verifyCaller, isAdminCaller, readBalance, setBalance, adjustBalance } from "@/lib/wallet";

// ---------------------------------------------------------------------------
// ADMIN-ONLY wallet API (used by the admin APK).
//
//   GET  /api/admin/wallet?uid=...      → { balance }   (one user)
//   GET  /api/admin/wallet              → { balances: { uid: number, ... } }
//                                          (up to 500 users, for the Users list)
//   POST /api/admin/wallet  { uid, balance }        → set an exact balance
//   POST /api/admin/wallet  { uid, delta, reason }  → add / subtract
//
// Balances live encrypted in Firestore (`users.walletEnc`); this route is the
// only place they are decrypted, and only for an admin token.
// ---------------------------------------------------------------------------

export async function GET(request) {
  const caller = await verifyCaller(request);
  if (!caller) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isAdminCaller(caller)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const ctx = adminDb();
  if (!ctx) return NextResponse.json({ error: "server_unavailable" }, { status: 500 });

  const uid = new URL(request.url).searchParams.get("uid") || "";

  try {
    const { db, admin } = ctx;

    // ---- single user ----
    if (uid) {
      const snap = await db.collection("users").doc(uid).get();
      if (!snap.exists) return NextResponse.json({ error: "not_found" }, { status: 404 });
      const data = snap.data() || {};
      if (!data.walletEnc) {
        // migrate legacy plain balance on first read
        const legacy = Math.round(Number(data.walletBalance) || 0);
        await setBalance(db, admin, uid, legacy);
        return NextResponse.json({ uid, balance: legacy, migrated: true });
      }
      return NextResponse.json({ uid, balance: readBalance(data) });
    }

    // ---- all users (admin Users screen) ----
    const all = await db.collection("users").limit(500).get();
    const balances = {};
    const toMigrate = [];

    all.docs.forEach((d) => {
      const data = d.data() || {};
      if (data.walletEnc) {
        balances[d.id] = readBalance(data);
      } else {
        const legacy = Math.round(Number(data.walletBalance) || 0);
        balances[d.id] = legacy;
        if (legacy > 0) toMigrate.push([d.id, legacy]);
      }
    });

    // Encrypt legacy plain balances in the background (best effort).
    for (const [id, value] of toMigrate) {
      try { await setBalance(db, admin, id, value); } catch (_) { /* ignore */ }
    }

    return NextResponse.json({ balances });
  } catch (e) {
    console.error("admin wallet GET error:", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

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

  const uid = String(body?.uid || "").trim();
  if (!uid) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  const reason = String(body?.reason || "");

  try {
    const { db, admin } = ctx;
    const before = readBalance((await db.collection("users").doc(uid).get()).data() || {});

    let after;
    if (body?.delta !== undefined && body?.delta !== null) {
      after = await adjustBalance(db, admin, uid, Number(body.delta) || 0);
    } else if (body?.balance !== undefined && body?.balance !== null) {
      after = await setBalance(db, admin, uid, Number(body.balance) || 0);
    } else {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }

    // Audit trail (same collection the APK already used).
    try {
      await db.collection("balanceLogs").add({
        userId: uid,
        previousBalance: before,
        newBalance: after,
        amountChanged: after - before,
        adminUid: caller.uid,
        adminName: "",
        adminEmail: "",
        reason,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    } catch (_) { /* non-fatal */ }

    return NextResponse.json({ uid, balance: after });
  } catch (e) {
    if (e?.code === "insufficient_balance") {
      return NextResponse.json({ error: "insufficient_balance", balance: e.balance });
    }
    console.error("admin wallet POST error:", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
