/**
 * Free Fire UID → account name lookup.
 *
 * The Games Kinbo API key must NEVER reach the browser, so this helper only
 * calls our own server route (/api/ff-info), which holds the key in the Vercel
 * env var FF_API_KEY and handles the region fallback server-side.
 *
 * Free Fire ONLY — other games do not support the checker and the checkout page
 * hides the button for them.
 *
 * Returns { ok, name?, level?, region?, error? }
 */
export async function fetchFreeFireName(uid, settings) {
  const cfg = (settings && settings.ffInfo) || {};
  if (cfg.enabled === false) {
    return { ok: false, error: "Account name check is currently turned off." };
  }

  const clean = String(uid || "").trim();
  if (!/^\d{5,15}$/.test(clean)) {
    return { ok: false, error: "Please enter a valid UID (5–15 digits)." };
  }

  try {
    const res = await fetch(
      `/api/ff-info?uid=${encodeURIComponent(clean)}&game=Free%20Fire`,
      { headers: { Accept: "application/json" }, cache: "no-store" }
    );
    const data = await res.json().catch(() => null);

    if (data && data.ok) {
      return { ok: true, name: data.name, level: data.level ?? null, region: data.region ?? null };
    }

    return { ok: false, error: (data && data.message) || "Account not found. Please check the UID." };
  } catch (_) {
    return { ok: false, error: "Network error while checking the account. Please try again." };
  }
}
