"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useSettings } from "@/context/SettingsContext";
import AuthGuard from "@/components/AuthGuard";
import Loader from "@/components/Loader";
import ErrorState from "@/components/ErrorState";
import { getProduct, createOrder } from "@/lib/db";
import { formatMoney } from "@/lib/utils";
import { fetchFreeFireName } from "@/lib/ff";
import { checkoutFields, normalizeInputType } from "@/lib/orderFields";

function CheckoutInner() {
  const { user, profile, refreshProfile } = useAuth();
  const settings = useSettings();
  const router = useRouter();
  const params = useSearchParams();
  const productId = params.get("product");

  const [product, setProduct] = useState(undefined);
  const [error, setError] = useState(null);
  const [gameUid, setGameUid] = useState("");
  const [gamePassword, setGamePassword] = useState("");
  const [gameName, setGameName] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [method, setMethod] = useState("bkash");
  const [trxId, setTrxId] = useState("");
  const [senderNumber, setSenderNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [needsDeposit, setNeedsDeposit] = useState(false);
  // Account-name check state
  const [checkingName, setCheckingName] = useState(false);
  const [accountInfo, setAccountInfo] = useState(null); // { ok, name, level, region, error }
  const [nameError, setNameError] = useState("");
  // UID check cooldown: 2 minutes after every check (per browser, survives reload)
  const COOLDOWN_SEC = 120;
  const [cooldown, setCooldown] = useState(0); // seconds left, 0 = can check

  useEffect(() => {
    if (!productId) return;
    getProduct(productId)
      .then((p) => setProduct(p))
      .catch((e) => setError(e.message));
  }, [productId]);

  // Restore a running cooldown after a reload and count it down every second.
  useEffect(() => {
    try {
      const until = Number(localStorage.getItem("ffCheckUntil") || 0);
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left > 0) setCooldown(left);
    } catch (_) { /* ignore */ }

    const t = setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  if (error) return <div className="container section"><ErrorState message={error} /></div>;
  if (product === undefined) return <div className="container section"><Loader label="Loading checkout..." /></div>;
  if (product === null) {
    return (
      <div className="container section">
        <div className="state-box">
          <div className="state-icon">🚫</div>
          <h3>Product not found</h3>
          <Link href="/products" className="btn btn-primary" style={{ marginTop: 12 }}>Browse Products</Link>
        </div>
      </div>
    );
  }

  const payInfo = settings.payment[method];
  const usingWallet = method === "wallet";
  const walletBalance = profile?.walletBalance || 0;
  const insufficient = usingWallet && walletBalance < product.price;
  // Which inputs this package needs (set per product by the admin).
  const inputType = normalizeInputType(product.inputType);
  const fields = checkoutFields(inputType);
  const needsPasswordField = fields.includes("gamePassword");
  const needsLoginPassword = fields.includes("loginPassword");
  const needsEmailPassword = fields.includes("emailPassword");
  const needsGameName = fields.includes("gameName");

  // Account-name check works for Free Fire ONLY (Games Kinbo API is FF only).
  const canCheckName =
    /free\s*fire/i.test(String(product.game || "")) &&
    settings.ffInfo?.enabled !== false;

  function startCooldown() {
    setCooldown(COOLDOWN_SEC);
    try {
      localStorage.setItem("ffCheckUntil", String(Date.now() + COOLDOWN_SEC * 1000));
    } catch (_) { /* ignore */ }
  }

  async function checkName() {
    if (cooldown > 0) return;
    setNameError("");
    setAccountInfo(null);
    const uid = gameUid.trim();
    if (!uid || uid.length < 5) {
      setNameError("Please enter a valid UID first.");
      return;
    }
    setCheckingName(true);
    // The cooldown starts as soon as a check is attempted — one check per 2 min.
    startCooldown();
    try {
      const res = await fetchFreeFireName(uid, settings);
      if (res.ok) {
        setAccountInfo(res);
        // Auto-fill the in-game name field when the package asks for it.
        if (res.name && !gameName) setGameName(res.name);
      } else {
        setNameError(res.error || "Could not find this account.");
      }
    } catch (e) {
      setNameError("Something went wrong while checking.");
    } finally {
      setCheckingName(false);
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    setFormError("");

    if (!gameUid.trim() || gameUid.trim().length < 5) {
      setFormError("Please enter a valid game UID / Player ID.");
      return;
    }
    if (needsPasswordField && !gamePassword.trim()) {
      setFormError("Please enter your account password (required for this package).");
      return;
    }
    if (needsLoginPassword && !loginPassword.trim()) {
      setFormError("Please enter your login password (required for this package).");
      return;
    }
    if (needsEmailPassword && !emailPassword.trim()) {
      setFormError("Please enter your account email password (required for this package).");
      return;
    }
    if (needsGameName && !gameName.trim()) {
      setFormError("Please enter your in-game name.");
      return;
    }
    if (!usingWallet && !trxId.trim()) {
      setFormError("Please enter your payment Transaction ID (TrxID).");
      return;
    }
    if (!usingWallet && !senderNumber.trim()) {
      setFormError("Please enter the number you sent money FROM (sender number).");
      return;
    }
    if (insufficient) {
      setNeedsDeposit(true);
      setFormError(
        `Your wallet balance (${formatMoney(walletBalance)}) is not enough for this order (${formatMoney(product.price)}). Please deposit first.`
      );
      return;
    }

    setSubmitting(true);
    try {
      // Re-read the product so the price/availability used for the order is fresh.
      let liveProduct = product;
      try {
        const fresh = await getProduct(product.id);
        if (fresh) liveProduct = fresh;
        else throw new Error("gone");
      } catch (_) {
        setFormError("This product is no longer available.");
        setSubmitting(false);
        return;
      }

      if (usingWallet && Number(walletBalance || 0) < Number(liveProduct.price || 0)) {
        setNeedsDeposit(true);
        setSubmitting(false);
        setFormError(
          `Insufficient balance. You need ${formatMoney(Number(liveProduct.price || 0) - Number(walletBalance || 0))} more. Please deposit first.`
        );
        return;
      }

      const order = await createOrder({
        gameUid,
        gamePassword,
        loginPassword,
        emailPassword,
        gameName,
        product: liveProduct,
        paymentMethod: usingWallet ? "wallet" : method,
        paymentTrxId: trxId,
        paymentNumber: usingWallet ? "" : payInfo.number,
        senderNumber: senderNumber.trim(),
      });
      // Refresh the (server-held) wallet balance so the UI matches Firestore.
      if (refreshProfile) { try { await refreshProfile(); } catch (_) {} }
      router.replace(`/order/${order.id}?success=1`);
    } catch (err) {
      console.error(err);
      if (err?.code === "password_required") {
        setFormError("This package needs your account password.");
      } else if (err?.code === "product_unavailable") {
        setFormError("This product is no longer available.");
      } else if (err?.code === "unauthorized") {
        setFormError("Please sign in again to place the order.");
      } else if (err?.code === "insufficient_balance") {
        setNeedsDeposit(true);
        setFormError(
          `Insufficient wallet balance. You need ${formatMoney((err.required || 0) - (err.balance || 0))} more. Please deposit first.`
        );
      } else {
        setFormError("Failed to place order. Please try again.");
      }
      setSubmitting(false);
    }
  }

  return (
    <div className="container section" style={{ maxWidth: 640 }}>
      <div className="dash-head">
        <h2>Checkout</h2>
        <Link href={`/products/${product.id}`} className="btn btn-outline btn-sm">← Back</Link>
      </div>

      <div className="card">
        <div className="order-detail" style={{ marginBottom: 20 }}>
          <div className="order-row">
            <span className="k">Product</span>
            <span className="v">{product.name}</span>
          </div>
          {product.diamondAmount ? (
            <div className="order-row">
              <span className="k">Diamonds</span>
              <span className="v">💎 {product.diamondAmount}</span>
            </div>
          ) : null}
          <div className="order-row">
            <span className="k">Total</span>
            <span className="v" style={{ fontSize: 20, color: "var(--primary)" }}>{formatMoney(product.price)}</span>
          </div>
        </div>

        <form className="form" onSubmit={onSubmit}>
          {formError && (
            <div className="form-error">
              {formError}
              {needsDeposit && (
                <Link href="/deposit" className="btn btn-accent btn-sm" style={{ marginTop: 10, display: "inline-block", marginLeft: 8 }}>
                  ＋ Deposit Now
                </Link>
              )}
            </div>
          )}

          <div className="field">
            <label>
              {inputType === "user_pass"
                ? "Login User / Player ID *"
                : inputType === "email_pass"
                ? "Account Email / Player ID *"
                : "Game UID / Player ID *"}
            </label>
            <input
              type="text"
              value={gameUid}
              onChange={(e) => { setGameUid(e.target.value); setAccountInfo(null); setNameError(""); }}
              placeholder={product.game === "Free Fire" ? "e.g. 1234567890" : "Enter your Player ID"}
              required
            />
            {canCheckName && (
              <div className="uid-check">
                {!accountInfo?.ok ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm uid-check-btn"
                      onClick={checkName}
                      disabled={checkingName || cooldown > 0}
                    >
                      {checkingName
                        ? "Checking…"
                        : cooldown > 0
                        ? `⏳ Check again in ${Math.floor(cooldown / 60)}:${String(cooldown % 60).padStart(2, "0")}`
                        : "🔍 Check Account Name"}
                    </button>
                    <span className="uid-hint">
                      {cooldown > 0
                        ? `⏳ প্রতি ২ মিনিটে একবার চেক করা যাবে — ${Math.floor(cooldown / 60)}:${String(cooldown % 60).padStart(2, "0")} বাকি`
                        : "ℹ️ ২ মিনিটে একবার চেক করা যাবে"}
                    </span>
                  </>
                ) : (
                  <div className="uid-result">
                    <span className="uid-check-icon">✅</span>
                    <div>
                      <strong className="uid-name">{accountInfo.name}</strong>
                      {accountInfo.level != null && (
                        <span className="uid-meta">Level {accountInfo.level}{accountInfo.region ? ` · ${accountInfo.region}` : ""}</span>
                      )}
                    </div>
                  </div>
                )}
                {nameError && (
                  <div className="uid-error">
                    {/not configured|turned off|unavailable/i.test(nameError)
                      ? "UID নাম চেক করা এখন বন্ধ আছে — UID ঠিকভাবে দিয়ে অর্ডার করতে পারবেন।"
                      : nameError}
                  </div>
                )}
              </div>
            )}
            <div className="field-hint">⚠️ Double check your UID — wrong UID cannot be refunded.</div>
          </div>

          {needsGameName && (
            <div className="field">
              <label>In-game Name *</label>
              <input
                type="text"
                value={gameName}
                onChange={(e) => setGameName(e.target.value)}
                placeholder="আপনার ইন-গেম নাম"
              />
              <div className="field-hint">যে নামটা গেমে দেখা যায়।</div>
            </div>
          )}

          {needsLoginPassword && (
            <div className="field">
              <label>Login Password * 🔐</label>
              <input
                type="text"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="অ্যাকাউন্টের লগইন পাসওয়ার্ড"
                autoComplete="off"
              />
              <div className="field-hint">
                🔐 এনক্রিপ্টেড হয়ে সেভ হবে — শুধু অ্যাডমিন টপ আপের সময় দেখতে পারবে।
              </div>
            </div>
          )}

          {needsEmailPassword && (
            <div className="field">
              <label>Email Password * 🔐</label>
              <input
                type="text"
                value={emailPassword}
                onChange={(e) => setEmailPassword(e.target.value)}
                placeholder="অ্যাকাউন্ট ইমেইলের পাসওয়ার্ড"
                autoComplete="off"
              />
              <div className="field-hint">
                🔐 এনক্রিপ্টেড হয়ে সেভ হবে — শুধু অ্যাডমিন দেখতে পারবে।
              </div>
            </div>
          )}

          {needsPasswordField && (
            <div className="field">
              <label>Account Password * 🔐</label>
              <input
                type="text"
                value={gamePassword}
                onChange={(e) => setGamePassword(e.target.value)}
                placeholder="আপনার গেম অ্যাকাউন্টের পাসওয়ার্ড"
                autoComplete="off"
              />
              <div className="field-hint">
                🔐 This package needs your Player ID + Password. Only the admin uses it for the top up.
              </div>
            </div>
          )}

          <div className="field">
            <label>Payment Method</label>
            <div className="pay-grid">
              <div className={method === "bkash" ? "pay-option active" : "pay-option"} onClick={() => setMethod("bkash")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="pay-logo-img" src={settings.payLogos?.bkash || "/pay/bkash.png"} alt="bKash" />
                bKash
              </div>
              <div className={method === "nagad" ? "pay-option active" : "pay-option"} onClick={() => setMethod("nagad")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="pay-logo-img" src={settings.payLogos?.nagad || "/pay/nagad.png"} alt="Nagad" />
                Nagad
              </div>
              <div className={method === "rocket" ? "pay-option active" : "pay-option"} onClick={() => setMethod("rocket")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="pay-logo-img" src={settings.payLogos?.rocket || "/pay/rocket.png"} alt="Rocket" />
                Rocket
              </div>
              <div className={method === "wallet" ? "pay-option active" : "pay-option"} onClick={() => setMethod("wallet")}>
                <span className="pay-logo">👛</span> Wallet
              </div>
            </div>
          </div>

          {usingWallet ? (
            <div className={insufficient ? "alert alert-warning" : "alert alert-info"}>
              Wallet balance: <strong>{formatMoney(walletBalance)}</strong>
              {insufficient ? (
                <>
                  {" "}— Insufficient. You need <strong>{formatMoney(Number(product.price || 0) - Number(walletBalance || 0))}</strong> more.
                  <Link href="/deposit" className="btn btn-accent btn-sm" style={{ marginTop: 10, display: "inline-block" }}>
                    ＋ Deposit Now
                  </Link>
                </>
              ) : ""}
            </div>
          ) : (
            <div className="alert alert-info">
              Send <strong>{formatMoney(product.price)}</strong> to this {method.toUpperCase()} number:<br />
              <strong style={{ fontSize: 18 }}>{payInfo.number}</strong> ({payInfo.type})
            </div>
          )}

          {!usingWallet && (
            <>
              <div className="field">
                <label>Sender Number *</label>
                <input type="tel" value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} placeholder="যে নম্বর থেকে টাকা পাঠিয়েছেন (01XXXXXXXXX)" required />
                <div className="field-hint">Enter the number you sent money FROM.</div>
              </div>

              <div className="field">
                <label>Transaction ID (TrxID) *</label>
                <input type="text" value={trxId} onChange={(e) => setTrxId(e.target.value)} placeholder="e.g. 9XK2ABCDEF" required />
                <div className="field-hint">Enter the TrxID shown after you send money.</div>
              </div>
            </>
          )}

          <button className="btn btn-accent btn-block" disabled={submitting || (usingWallet && insufficient)}>
            {submitting ? "Placing order..." : `Confirm Order — ${formatMoney(product.price)}`}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<div className="container section"><Loader /></div>}>
        <CheckoutInner />
      </Suspense>
    </AuthGuard>
  );
}
