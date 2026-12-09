import { getAdmin } from "./admin";
import { encryptAmount, decryptAmount, encryptText, decryptText } from "./crypto";

// ---------------------------------------------------------------------------
// Server-only wallet + order-secret layer.
//
// Firestore stores:
//   users/{uid}.walletEnc        = encrypted balance   (never readable by client)
//   users/{uid}.walletBalance    = plain number, ONLY for backward compatibility
//                                  (the website/AuthContext no longer reads it)
//
//   orders/{id}.gamePasswordEnc  = encrypted password
//   orders/{id}.gamePassword     = removed from the doc after encryption
//   orders/{id}.contactEmailEnc  = encrypted email
//   orders/{id}.contactPhoneEnc  = encrypted phone
//   orders/{id}.customerEmail / customerPhone → removed (kept as empty string)
//
// Every read of an encrypted field goes through a serverless route that first
// verifies the caller's Firebase ID token — a plain user can never decrypt,
// not even their own order password, because the key lives only on the server.
// ---------------------------------------------------------------------------

export function adminDb() {
  const admin = getAdmin();
  if (!admin) return null;
  return { admin, db: admin.firestore() };
}

/** Read a user's real (decrypted) balance. Falls back to the legacy field. */
export function readBalance(userData) {
  const data = userData || {};
  if (data.walletEnc) return decryptAmount(data.walletEnc);
  return Math.round(Number(data.walletBalance) || 0);
}

/** Write a user's balance as an encrypted field (legacy field removed). */
export async function setBalance(db, admin, uid, newBalance) {
  const value = Math.round(Number(newBalance) || 0);
  const ref = db.collection("users").doc(uid);
  await ref.set(
    {
      walletEnc: encryptAmount(value),
      walletBalance: admin.firestore.FieldValue.delete(),
      walletUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  return value;
}

/** Add (or subtract) from the encrypted balance atomically-ish. Returns new balance. */
export async function adjustBalance(db, admin, uid, delta) {
  const ref = db.collection("users").doc(uid);
  const snap = await ref.get();
  if (!snap.exists) throw new Error("user_not_found");
  const current = readBalance(snap.data());
  const next = current + Math.round(Number(delta) || 0);
  if (next < 0) {
    const err = new Error("insufficient_balance");
    err.code = "insufficient_balance";
    err.balance = current;
    throw err;
  }
  await setBalance(db, admin, uid, next);
  return next;
}

/** Encrypt the sensitive fields of an order before it is stored. */
export function encryptedOrderFields({
  gamePassword,
  contactEmail,
  contactPhone,
  loginPassword,
  emailPassword,
}) {
  return {
    gamePasswordEnc: gamePassword ? encryptText(gamePassword) : "",
    contactEmailEnc: contactEmail ? encryptText(contactEmail) : "",
    contactPhoneEnc: contactPhone ? encryptText(contactPhone) : "",
    loginPasswordEnc: loginPassword ? encryptText(loginPassword) : "",
    emailPasswordEnc: emailPassword ? encryptText(emailPassword) : "",
  };
}

/** Decrypt the sensitive fields for an authorized reader. */
export function decryptedOrderFields(data) {
  return {
    gamePassword: decryptText(data?.gamePasswordEnc || ""),
    contactEmail: decryptText(data?.contactEmailEnc || ""),
    contactPhone: decryptText(data?.contactPhoneEnc || ""),
    loginPassword: decryptText(data?.loginPasswordEnc || ""),
    emailPassword: decryptText(data?.emailPasswordEnc || ""),
  };
}

/**
 * Verify a Firebase ID token coming from the website (Authorization: Bearer ...).
 * Returns { uid, role } or null.
 */
export async function verifyCaller(request) {
  const admin = getAdmin();
  if (!admin) return null;
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    let role = decoded.role || "customer";
    try {
      const u = await admin.firestore().collection("users").doc(decoded.uid).get();
      if (u.exists && u.get("role")) role = u.get("role");
    } catch (_) { /* ignore */ }
    return { uid: decoded.uid, role };
  } catch (_) {
    return null;
  }
}

export function isAdminCaller(caller) {
  return !!caller && caller.role === "admin";
}
