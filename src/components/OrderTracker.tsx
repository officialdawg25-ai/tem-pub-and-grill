import { useCallback, useEffect, useState } from "react";
import { KeyRound, RefreshCw, ShieldCheck, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import { formatCode, forgetOrder, type SavedOrder } from "../lib/orders";

const STEPS = [
  ["submitted", "Order placed"],
  ["confirmed", "Accepted"],
  ["preparing", "On the grill"],
  ["ready", "Ready"],
  ["completed", "Collected"],
] as const;
const rank = (status: string) => ({ submitted: 0, received: 1, confirmed: 1, preparing: 2, ready: 3, completed: 4 } as Record<string, number>)[status] ?? 0;

type Live = { payment?: string; status?: string; order_number?: string } | null;

// Shows the customer's collection code and the live progress of their order.
// The code is kept only on this device; TEM stores nothing but a one-way hash of it.
export default function OrderTracker({ orders, onClose }: { orders: SavedOrder[]; onClose: () => void }) {
  const [active, setActive] = useState(orders[0]?.ref || "");
  const [live, setLive] = useState<Live>(null);
  const [checking, setChecking] = useState(false);
  const order = orders.find((o) => o.ref === active) || orders[0];
  const check = useCallback(async () => {
    if (!supabase || !order) return;
    setChecking(true);
    const { data, error } = await supabase.functions.invoke("payfast-status", { body: { payment_id: order.ref } });
    setChecking(false);
    setLive(error || !data ? null : { payment: data.status, status: data.order_status || undefined, order_number: data.order_number });
  }, [order]);
  useEffect(() => {
    void check();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void check(); }, 30000);
    return () => window.clearInterval(timer);
  }, [check]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!order) return null;
  const status = live?.status || "submitted";
  const cancelled = status === "cancelled";
  const paid = live?.payment === "paid";
  return <div className="product-detail-backdrop tem-tracker-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="tem-tracker" role="dialog" aria-modal="true" aria-labelledby="tem-tracker-title">
      <button type="button" className="tem-options-close" onClick={onClose} aria-label="Close"><X size={18}/></button>
      {orders.length > 1 && <div className="tem-tracker-tabs">{orders.map((o) => <button type="button" key={o.ref} className={o.ref === order.ref ? "is-on" : ""} onClick={() => { setLive(null); setActive(o.ref); }}>{o.order_number}</button>)}</div>}
      <span className="tem-tracker-kicker">YOUR TEM ORDER</span>
      <h2 id="tem-tracker-title">{order.order_number}</h2>
      {order.code ? <div className="tem-code-card">
        <span><KeyRound size={15}/> COLLECTION CODE</span>
        <strong aria-label={"Collection code " + order.code.split("").join(" ")}>{formatCode(order.code)}</strong>
        <p>Show this code to the cashier when you collect. Keep it private: anyone with this code can collect your order, and TEM staff will never ask for it by phone or message.</p>
      </div> : <div className="tem-code-card is-muted"><span><ShieldCheck size={15}/> ORDER REFERENCE</span><p>Show your order number at the counter.</p></div>}
      <div className={"tem-tracker-pay " + (paid ? "is-paid" : live?.payment === "failed" || live?.payment === "cancelled" ? "is-failed" : "")}>
        {paid ? "Payment confirmed" : live?.payment === "failed" || live?.payment === "cancelled" ? "Payment not completed: this order will not be prepared" : live ? "Waiting for PayFast to confirm your payment" : "Checking payment…"}
      </div>
      {cancelled ? <p className="tem-tracker-cancelled">This order was cancelled. Please contact TEM if you need help.</p> :
      <ol className="tem-tracker-steps">{STEPS.map(([key, label], i) => <li key={key} className={rank(status) > i ? "is-done" : rank(status) === i ? "is-now" : ""}><i/>{label}</li>)}</ol>}
      <div className="tem-tracker-actions">
        <button type="button" onClick={() => void check()} disabled={checking}><RefreshCw size={14}/> {checking ? "Checking…" : "Refresh status"}</button>
        {status === "completed" && <button type="button" className="is-quiet" onClick={() => { forgetOrder(order.ref); onClose(); }}>Remove from this device</button>}
      </div>
    </section>
  </div>;
}
