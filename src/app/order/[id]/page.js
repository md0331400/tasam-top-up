"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import AuthGuard from "@/components/AuthGuard";
import Loader from "@/components/Loader";
import OrderCard from "@/components/OrderCard";
import { subscribeOrder, getOrderSecrets } from "@/lib/db";
import { formatMoney } from "@/lib/utils";

function OrderInner() {
  const { id } = useParams();
  const params = useSearchParams();
  const success = params.get("success");
  const { user } = useAuth();

  const [order, setOrder] = useState(undefined);
  const [showSuccess, setShowSuccess] = useState(!!success);
  const [secrets, setSecrets] = useState(null);

  useEffect(() => {
    const unsub = subscribeOrder(id, (o) => {
      setOrder(o);
      // Contact info is stored encrypted → decrypt through the server.
      if (o && user) {
        getOrderSecrets(id).then(setSecrets).catch(() => {});
      }
    });
    return () => unsub();
  }, [id, user]);

  // Auto-dismiss the big success banner after a few seconds so the order
  // details are visible, but keep it long enough to be clearly seen.
  useEffect(() => {
    if (!success) return;
    const t = setTimeout(() => setShowSuccess(false), 9000);
    return () => clearTimeout(t);
  }, [success]);

  if (order === undefined) return <div className="container section"><Loader label="Loading order..." /></div>;
  if (order === null) {
    return (
      <div className="container section">
        <div className="state-box">
          <div className="state-icon">🚫</div>
          <h3>Order not found</h3>
          <Link href="/dashboard" className="btn btn-primary" style={{ marginTop: 12 }}>Go to Dashboard</Link>
        </div>
      </div>
    );
  }

  const isOwner = user && order.userId === user.uid;

  return (
    <div className="container section" style={{ maxWidth: 640 }}>
      {/* ---------- ORDER PLACED SUCCESS SCREEN ---------- */}
      {showSuccess && (
        <div className="order-success">
          <div className="order-success-ring">✅</div>
          <h2>Order Confirmed!</h2>
          <p className="order-success-sub">আপনার অর্ডারটি সফলভাবে জমা হয়েছে</p>

          <div className="order-success-box">
            <div className="order-success-row">
              <span>Order ID</span>
              <strong>{order.orderId || order.id}</strong>
            </div>
            <div className="order-success-row">
              <span>Product</span>
              <strong>{order.productName}</strong>
            </div>
            <div className="order-success-row">
              <span>Player UID</span>
              <strong>{order.gameUid}</strong>
            </div>
            <div className="order-success-row">
              <span>Amount</span>
              <strong>{formatMoney(order.amount)}</strong>
            </div>
            <div className="order-success-row">
              <span>Payment</span>
              <strong style={{ textTransform: "capitalize" }}>{order.paymentMethod}</strong>
            </div>
            <div className="order-success-row">
              <span>Status</span>
              <strong className="order-success-status">⏳ Pending — admin will process shortly</strong>
            </div>
          </div>

          <p className="order-success-note">
            📢 Order status এখানেই লাইভ আপডেট হবে — completed হলেই নোটিফিকেশন পাবেন।
            নতুন করে অর্ডার করার দরকার নেই, একবার অর্ডারই যথেষ্ট।
          </p>

          <div className="order-success-actions">
            <Link href="/orders" className="btn btn-primary btn-sm">📋 My Orders</Link>
            <Link href="/products" className="btn btn-outline btn-sm">🎮 Continue Shopping</Link>
          </div>
        </div>
      )}

      <div className="dash-head">
        <h2>Order Details</h2>
        <Link href="/orders" className="btn btn-outline btn-sm">All Orders</Link>
      </div>

      <OrderCard order={order} />

      {order.inputType === "number_pass" && (
        <div className="alert alert-info" style={{ marginTop: 14 }}>
          🔐 <strong>Password secured.</strong> This order used a Player ID + Password package.
          Your password is stored encrypted and is visible only to the admin who completes the top up.
          For your safety it is <strong>not shown here</strong> (not even to you).
        </div>
      )}

      {secrets && secrets.contactEmail && (
        <div className="alert alert-info" style={{ marginTop: 14 }}>
          📧 Contact on this order: <strong>{secrets.contactEmail}</strong>
          {secrets.contactPhone ? <> · 📱 <strong>{secrets.contactPhone}</strong></> : null}
        </div>
      )}

      {order.refunded && order.status === "cancelled" && (
        <div className="alert alert-success" style={{ marginTop: 14 }}>
          💰 Order cancelled. Amount refunded to your wallet balance.
        </div>
      )}

      {order.status === "cancelled" && order.cancellationReason && (
        <div className="alert alert-danger" style={{ marginTop: 14 }}>
          <strong>Cancel Reason :</strong> {order.cancellationReason}
        </div>
      )}

      {order.status === "failed" && order.cancellationReason && (
        <div className="alert alert-danger" style={{ marginTop: 14 }}>
          <strong>Failed Reason :</strong> {order.cancellationReason}
        </div>
      )}

      {isOwner && order.status === "pending" && (
        <div className="alert alert-info" style={{ marginTop: 20 }}>
          ⏳ Your order is pending. An admin will process it shortly. You&apos;ll be notified when it&apos;s completed.
        </div>
      )}

      {isOwner && order.status === "processing" && (
        <div className="alert alert-info" style={{ marginTop: 20 }}>
          ⏳ Your order is being processed. You&apos;ll be notified once it&apos;s completed.
        </div>
      )}

      <div style={{ marginTop: 20, display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Link href="/orders" className="btn btn-primary">My Orders</Link>
        <Link href="/products" className="btn btn-outline">Continue Shopping</Link>
      </div>
    </div>
  );
}

export default function OrderPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<div className="container section"><Loader /></div>}>
        <OrderInner />
      </Suspense>
    </AuthGuard>
  );
}
