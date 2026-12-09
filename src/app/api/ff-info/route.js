import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/admin";

// ---------------------------------------------------------------------------
// GET /api/ff-info?uid=123456789&game=Free Fire
//
// Server-side proxy for the Games Kinbo Free Fire info API.
//
// WHY: the API key used to sit in `src/lib/config.js` (browser-visible), so
// anybody could open DevTools and copy it. Now the key lives ONLY in the Vercel
// env var FF_API_KEY and never leaves the server.
//
// The route is also where the region fallback happens: Games Kinbo returns
// {"error": "Invalid UID or server error..."} when the UID is not in the region
// we asked for, so we try BD → IND → SG → PK → ID → TH before giving up.
//
// Only Free Fire is supported (this API is Free Fire only) — the checkout page
// hides the "Check Account Name" button for every other game.
// ---------------------------------------------------------------------------

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_URL = "https://api.gameskinbo.com/ff-info/get";
const REGIONS = ["BD", "IND", "SG", "PK", "ID", "TH"];
const TIMEOUT_MS = 9000;

function extractName(data) {
  if (!data) return null;
  const candidates = [
    data.AccountInfo?.AccountName,
    data.basicInfo?.nickname,
    data.name,
    data.nickname,
    data.account_nickname,
    data.data?.nickname,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return null;
}

async function fetchRegion(uid, region, apiKey) {
  const url = `${BASE_URL}?uid=${encodeURIComponent(uid)}&region=${region}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "x-api-key": apiKey,
        "User-Agent": "GameTopUpBD/1.0 (+https://gametopupbd.vercel.app)",
      },
      signal: controller.signal,
      cache: "no-store",
    });

    const data = await res.json().catch(() => null);

    if (res.status === 401) return { fatal: "bad_key" };
    if (res.status === 429) return { fatal: "rate_limit" };

    const name = extractName(data);
    if (name) {
      return {
        ok: true,
        name,
        level:
          data?.AccountInfo?.AccountLevel ??
          data?.basicInfo?.level ??
          data?.level ??
          null,
        region: data?.AccountInfo?.AccountRegion || region,
      };
    }

    // "Invalid UID or server error" → most likely the account is in another
    // region, so the caller keeps trying the remaining regions.
    return { ok: false };
  } catch (_) {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const uid = String(searchParams.get("uid") || "").trim();
  const game = String(searchParams.get("game") || "").trim();

  if (!/^\d{5,15}$/.test(uid)) {
    return NextResponse.json(
      { ok: false, error: "invalid_uid", message: "Please enter a valid UID (5–15 digits)." },
      { status: 400 }
    );
  }

  if (game && !/free\s*fire/i.test(game)) {
    return NextResponse.json(
      { ok: false, error: "unsupported_game", message: "Account name check is only available for Free Fire." },
      { status: 400 }
    );
  }

  const apiKey = process.env.FF_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        error: "not_configured",
        message: "Account name check is not configured yet. Please contact support.",
      },
      { status: 503 }
    );
  }

  for (const region of REGIONS) {
    const result = await fetchRegion(uid, region, apiKey);

    if (result.ok) return NextResponse.json(result);

    if (result.fatal === "bad_key") {
      return NextResponse.json(
        { ok: false, error: "server_error", message: "Account check is temporarily unavailable." },
        { status: 502 }
      );
    }
    if (result.fatal === "rate_limit") {
      return NextResponse.json(
        { ok: false, error: "rate_limit", message: "Too many checks right now. Please try again in a minute." },
        { status: 429 }
      );
    }
  }

  return NextResponse.json(
    { ok: false, error: "not_found", message: "Account not found. Please check the UID." },
    { status: 404 }
  );
}
