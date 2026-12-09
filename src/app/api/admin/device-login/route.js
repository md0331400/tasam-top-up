import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/admin";

// ---------------------------------------------------------------------------
// POST /api/admin/device-login
//
// Admin authentication via an authorized Device Key.
//
// SIMPLE MODEL:
//   • Authorize a device = create a doc in `adminDevices` whose DOCUMENT ID is
//     the Device Key. Only `deviceName` is needed (no uid / email / isActive).
//   • Revoke a device = delete that doc.
//   • The admin user is resolved automatically (`users` doc with role=="admin",
//     or `settings/admin.uid`).
//
// Responses:
//   { token }                       → success
//   { error: "not_authorized" }     → key doc missing
//   { error: "no_admin_user" }      → no users doc with role=="admin"
//   { error: "device_disabled" }    → isActive === false
//   { error: "server_unavailable" } → Firebase Admin env vars missing
//   { error: "server_error" }       → unexpected (e.g. private key invalid)
//
// GET returns a small diagnostic so the owner can see WHICH step fails without
// exposing any secret:  ?key=<deviceKey>
// ---------------------------------------------------------------------------

/** Normalise a device key: trim, uppercase, and compare without separators. */
function normKey(v) {
  return String(v || "").trim().toUpperCase().replace(/[\s-]/g, "");
}

async function resolveAdminUid(admin, db, deviceData) {
  if (deviceData?.uid) return deviceData.uid;

  if (deviceData?.adminEmail) {
    try {
      const u = await admin.auth().getUserByEmail(deviceData.adminEmail);
      return u.uid;
    } catch (_) { /* fall through */ }
  }

  try {
    const s = await db.collection("settings").doc("admin").get();
    if (s.exists) {
      const sd = s.data() || {};
      if (sd.uid) return sd.uid;
      if (sd.adminEmail) {
        try {
          const u = await admin.auth().getUserByEmail(sd.adminEmail);
          return u.uid;
        } catch (_) { /* fall through */ }
      }
    }
  } catch (_) { /* ignore */ }

  // Automatic fallback: the first user whose role is "admin".
  try {
    const snap = await db.collection("users").where("role", "==", "admin").limit(1).get();
    if (!snap.empty) return snap.docs[0].id;
  } catch (_) { /* ignore */ }

  return "";
}

/**
 * Look the device doc up. Tries the exact document id first, then a normalised
 * comparison against the keys in the collection (case / dash tolerant).
 */
async function findDeviceDoc(db, rawKey) {
  const exact = await db.collection("adminDevices").doc(String(rawKey).trim()).get();
  if (exact.exists) return exact;

  const all = await db.collection("adminDevices").limit(300).get();
  const wanted = normKey(rawKey);
  for (const d of all.docs) {
    if (normKey(d.id) === wanted) return d;
  }
  return null;
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const deviceKey = String(body?.deviceKey || "").trim();
  if (!deviceKey) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const admin = getAdmin();
  if (!admin) {
    return NextResponse.json({ error: "server_unavailable" }, { status: 500 });
  }

  try {
    const db = admin.firestore();

    // 1. Device must be authorized.
    const snap = await findDeviceDoc(db, deviceKey);
    if (!snap) return NextResponse.json({ error: "not_authorized" });

    const data = snap.data() || {};

    // 2. Optional explicit disable.
    if (data.isActive === false) {
      return NextResponse.json({ error: "device_disabled" });
    }

    // 3. Resolve the admin user.
    const uid = await resolveAdminUid(admin, db, data);
    if (!uid) return NextResponse.json({ error: "no_admin_user" });

    // 4. Stamp the login + remember the detected device name (best effort).
    try {
      const patch = { lastLoginAt: admin.firestore.FieldValue.serverTimestamp() };
      const name = String(body?.deviceName || "").trim();
      if (name && !String(data.deviceName || "").trim()) patch.deviceName = name;
      await snap.ref.update(patch);
    } catch (_) { /* non-fatal */ }

    // 5. Mint a custom token for the admin uid.
    const token = await admin.auth().createCustomToken(uid);
    return NextResponse.json({ token });
  } catch (e) {
    const msg = String(e?.message || e);
    console.error("device-login error:", msg);
    // Surface the reason in a non-secret code so the app can show something useful.
    const code = /private key|DECODER|PEM|invalid_grant|credential/i.test(msg)
      ? "server_bad_key"
      : "server_error";
    return NextResponse.json({ error: code }, { status: 500 });
  }
}

/** Diagnostic endpoint — shows which step fails, no secrets returned. */
export async function GET(request) {
  const key = new URL(request.url).searchParams.get("key") || "";
  const admin = getAdmin();
  const out = {
    route: "ok",
    deviceKeyReceived: key ? key.trim() : "(empty)",
    adminSdk: admin ? "ok" : "missing_env_vars",
    deviceFound: false,
    adminResolved: false,
  };

  if (!admin || !key) return NextResponse.json(out);
  try {
    const db = admin.firestore();
    const snap = await findDeviceDoc(db, key);
    out.deviceFound = !!snap;
    if (snap) {
      out.documentId = snap.id;
      out.isActive = snap.get("isActive") !== false;
      const uid = await resolveAdminUid(admin, db, snap.data() || {});
      out.adminResolved = !!uid;
      if (uid) out.adminUid = uid;
    }
  } catch (e) {
    out.error = String(e?.message || e);
  }
  return NextResponse.json(out);
}
