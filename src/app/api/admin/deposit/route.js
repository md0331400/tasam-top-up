import { NextResponse } from "next/server";
import { adminDb, verifyCaller, isAdminCaller, readBalance, setBalance } from "@/lib/wallet";

// ---------------------------------------------------------------------------
// POST /api/admin/deposit   { depositId, action: "approve" | "reject", reason }
//
// ADMIN ONLY. Approving a deposit credits the customer's ENCRYPTED wallet
// balance server-side (the APK can never write a plaintext balance).
// Rejecting just marks the deposit cancelled with a reason.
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

  const depositId = String(body?.depositId || "").trim();
  const action = String(body?.action || "").trim();
  const reason = String(body?.reason || "").trim();
  if (!depositId || !["approve", "reject"].includes(action)) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  try {
    const { db, admin } = ctx;
    const ref = db.collection("deposits").doc(depositId);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const dep = snap.data() || {};
    if (dep.status !== "pending") {
      return NextResponse.json({ error: "already_handled", status: dep.status });
    }

    const uid = String(dep.userId || "");
    const amount = Math.round(Number(dep.amount) || 0);

    if (action === "reject") {
      await ref.update({
        status: "cancelled",
        reason: reason || "Rejected by admin",
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ ok: true, status: "cancelled" });
    }

    if (!uid) return NextResponse.json({ error: "invalid_deposit" }, { status: 400 });

    // Duplicate Transaction ID guard: the same TrxID can never be credited twice.
    const trxId = String(dep.trxId || "").trim();
    if (trxId) {
      // (single-field query + client-side status check → no composite index needed)
      const sameTrx = await db.collection("deposits").where("trxId", "==", trxId).limit(10).get();
      const alreadyCredited = sameTrx.docs.some(
        (doc) => doc.id !== depositId && (doc.get("status") === "completed")
      );
      if (alreadyCredited) {
        return NextResponse.json({ error: "duplicate_trxid" });
      }
    }

    // Credit the encrypted balance.
    const uSnap = await db.collection("users").doc(uid).get();
    const current = readBalance(uSnap.data() || {});
    const next = await setBalance(db, admin, uid, current + amount);

    await ref.update({
      status: "completed",
      approvedBy: caller.uid,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    try {
      await db.collection("transactions").add({
        userId: uid,
        type: "deposit",
        amount,
        status: "completed",
        description: `Deposit via ${String(dep.method || "").toUpperCase()}`,
        depositId,
        number: String(dep.senderNumber || ""),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    } catch (_) { /* non-fatal */ }

    return NextResponse.json({ ok: true, status: "completed", balance: next });
  } catch (e) {
    console.error("admin deposit error:", e?.message || e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
