import crypto from "crypto";

// ---------------------------------------------------------------------------
// AES-256-GCM encryption helpers (server-only).
//
// The key NEVER reaches the browser or the APK: it lives in the Vercel env var
// WALLET_ENC_KEY and only serverless functions can decrypt.
//
//   WALLET_ENC_KEY = 64 hex chars  (32 bytes)  → recommended
//                    or any long random string (hashed to 32 bytes if needed)
//
// Encrypted values are stored as:  v1:<iv hex>:<tag hex>:<cipher hex>
// ---------------------------------------------------------------------------

const VERSION = "v1";

function getKey() {
  const raw = process.env.WALLET_ENC_KEY || process.env.DATA_ENC_KEY || "";
  if (!raw) {
    // Deterministic fallback derived from the Firebase private key so the app
    // never hard-crashes if the env var is missing. Still server-only.
    const seed = (process.env.FIREBASE_PRIVATE_KEY || "") + "|tasam-fallback";
    return crypto.createHash("sha256").update(seed).digest();
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  // Any other string → derive a stable 32-byte key.
  return crypto.createHash("sha256").update(raw).digest();
}

/** Encrypt a string (or number) → "v1:iv:tag:cipher" */
export function encryptText(plain) {
  if (plain === null || plain === undefined) return "";
  const text = String(plain);
  if (!text) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const enc = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("hex"), tag.toString("hex"), enc.toString("hex")].join(":");
}

/** Decrypt "v1:iv:tag:cipher" → string. Returns "" on any failure. */
export function decryptText(payload) {
  if (!payload || typeof payload !== "string") return "";
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) return "";
  try {
    const iv = Buffer.from(parts[1], "hex");
    const tag = Buffer.from(parts[2], "hex");
    const data = Buffer.from(parts[3], "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", getKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch (_) {
    return "";
  }
}

/** Encrypt a money amount (integer Taka). */
export function encryptAmount(n) {
  return encryptText(String(Math.round(Number(n) || 0)));
}

/** Decrypt a money amount → integer. */
export function decryptAmount(payload) {
  const t = decryptText(payload);
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n) : 0;
}
