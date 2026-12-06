import { useEffect, useMemo, useRef, useState } from "react";
import { BellRing, BellOff, Bike, Check, ChefHat, CircleAlert, Clock3, Delete, KeyRound, MessageCircle, PackageCheck, Search, ShieldCheck, ShoppingBag, Wallet, X } from "lucide-react";
import { supabase } from "../../lib/supabase";

export type BoardOrder = {
  id: string; order_number: string; customer_name: string; customer_phone: string; customer_email: string | null;
  fulfilment_method: string; delivery_address: string | null; customer_note: string | null; status: string;
  payment_status: string; payment_method?: string | null; total: number; currency: string; created_at: string;
  has_collection_code?: boolean; collected_at?: string | null; collection_method?: string | null; collection_locked_until?: string | null;
  order_items: Array<{ name: string; quantity: number; unit_price: number; line_total: number; options?: Array<{ group?: string; choice?: string }> | null; item_note?: string | null }>;
};
export type BoardProduct = { id: string; name: string; price: number; image_url: string | null; is_available: boolean; is_published: boolean; menu_group?: string | null };
type Role = "owner" | "manager" | "staff";

const money = (v: number) => new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR" }).format(v);
const shortRef = (n: string) => n.split("-").pop() || n;
const minutesSince = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
const paidLike = (o: BoardOrder) => o.payment_status === "paid" || o.payment_status === "not_required";

// South African numbers: 082… → 2782…; leaves international numbers as typed.
export function whatsappNumber(phone: string) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("0")) return "27" + digits.slice(1);
  return digits;
}
const templates = (o: BoardOrder) => {
  const first = o.customer_name.split(" ")[0];
  const collect = o.fulfilment_method === "collection";
  return [
    ["Order received", `Hi ${first}, TEM Pub & Grill has received your order ${o.order_number}. We'll let you know as soon as it's ready.`],
    ["On the grill", `Hi ${first}, your TEM order ${o.order_number} is on the grill now.`],
    ["Ready", collect
      ? `Hi ${first}, your TEM order ${o.order_number} is ready for collection. Please bring your 6-digit collection code and show it at the counter. Never share the code with anyone else; TEM will never ask for it by message.`
      : `Hi ${first}, your TEM order ${o.order_number} is ready and on its way to you.`],
    ["Running late", `Hi ${first}, sorry, your TEM order ${o.order_number} is taking a little longer than expected. We'll update you shortly.`],
    ["Item unavailable", `Hi ${first}, about your TEM order ${o.order_number}: one of the items is unavailable right now. Please reply and let us know what you'd like instead.`],
  ] as const;
};

const COLUMNS = [
  { key: "new", title: "New", statuses: ["submitted", "received"], icon: BellRing },
  { key: "accepted", title: "Accepted", statuses: ["confirmed"], icon: Check },
  { key: "cooking", title: "On the grill", statuses: ["preparing"], icon: ChefHat },
  { key: "ready", title: "Ready", statuses: ["ready"], icon: PackageCheck },
] as const;

function beep() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx(); const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = "sine"; o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
    g.gain.setValueAtTime(.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.25, ctx.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .5);
    o.start(); o.stop(ctx.currentTime + .55); o.onended = () => void ctx.close();
  } catch { /* audio unavailable */ }
}

export function OrderBoard({ orders, role, busy, onStatus, onRefresh, notify, onCollect, logs = [] }: {
  orders: BoardOrder[]; role: Role; busy: boolean; logs?: Array<{ id: string; order_id: string; channel: string; delivery_status: string; created_at: string }>;
  onStatus: (order: BoardOrder, status: string) => Promise<void>;
  onRefresh: () => Promise<void>; notify: (message: string) => void; onCollect: (order: BoardOrder) => void;
}) {
  const [now, setNow] = useState(Date.now());
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"all" | "collection" | "delivery">("all");
  const [sound, setSound] = useState(() => { try { return window.localStorage.getItem("tem-board-sound") !== "off"; } catch { return true; } });
  const [chat, setChat] = useState<BoardOrder | null>(null);
  const [mobileColumn, setMobileColumn] = useState<string>("new");
  const seen = useRef<Set<string> | null>(null);
  const mountedAt = useRef(Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t); }, []);
  useEffect(() => {
    const fresh = orders.filter((o) => o.status === "submitted").map((o) => o.id);
    // Alert only for orders that arrive while the board is open (not on first load).
    const settled = Date.now() - mountedAt.current > 4000;
    if (seen.current && settled && sound && fresh.some((id) => !seen.current!.has(id))) {
      beep();
      if ((navigator as any).userActivation?.hasBeenActive && "vibrate" in navigator) navigator.vibrate?.(200);
    }
    seen.current = new Set(fresh);
  }, [orders, sound]);
  const filtered = useMemo(() => orders.filter((o) => (mode === "all" || o.fulfilment_method === mode) && (!query.trim() || [o.order_number, o.customer_name, o.customer_phone].join(" ").toLowerCase().includes(query.trim().toLowerCase()))), [orders, mode, query]);
  const done = filtered.filter((o) => ["completed", "cancelled"].includes(o.status) && isToday(o.created_at));
  const stats = {
    live: orders.filter((o) => !["completed", "cancelled"].includes(o.status)).length,
    unpaid: orders.filter((o) => !["completed", "cancelled"].includes(o.status) && !paidLike(o)).length,
    ready: orders.filter((o) => o.status === "ready").length,
    today: orders.filter((o) => o.status === "completed" && isToday(o.created_at)).length,
    takings: orders.filter((o) => isToday(o.created_at) && o.payment_status === "paid" && o.status !== "cancelled").reduce((s, o) => s + Number(o.total), 0),
  };
  const toggleSound = () => { const next = !sound; setSound(next); try { window.localStorage.setItem("tem-board-sound", next ? "on" : "off"); } catch { /* ignore */ } if (next) beep(); };

  async function counterPayment(o: BoardOrder) {
    if (!supabase) return;
    const ref = window.prompt(`Record a counter payment of ${money(Number(o.total))} for ${o.order_number}?\nOptional: card slip or cash reference.`, "");
    if (ref === null) return;
    const { error } = await supabase.rpc("record_tem_counter_payment", { p_order_id: o.id, p_reference: ref });
    if (error) notify(/does not exist|schema cache/i.test(error.message) ? "Counter payments need the latest TEM database update (order lifecycle migration)." : error.message);
    else { notify(`Counter payment recorded for ${o.order_number}.`); await onRefresh(); }
  }
  async function cancel(o: BoardOrder) {
    if (!window.confirm(`Cancel order ${o.order_number} for ${o.customer_name}? The customer should be told why.`)) return;
    await onStatus(o, "cancelled");
  }

  function primary(o: BoardOrder) {
    const blocked = !paidLike(o);
    if (o.status === "submitted" || o.status === "received") return { label: "Accept order", next: "confirmed", blocked: false };
    if (o.status === "confirmed") return { label: blocked ? "Waiting for payment" : "Start cooking", next: "preparing", blocked };
    if (o.status === "preparing") return { label: "Mark ready", next: "ready", blocked };
    if (o.status === "ready") return { label: o.has_collection_code ? "Verify code & hand over" : "Hand over", next: "collect", blocked };
    return null;
  }

  function card(o: BoardOrder) {
    const age = minutesSince(o.created_at, now);
    const action = primary(o);
    const pay = o.payment_status === "paid" ? ["is-paid", o.payment_method === "counter" ? "Paid at counter" : "Paid online"] : o.payment_status === "not_required" ? ["is-paid", "No payment due"] : o.payment_status === "failed" || o.payment_status === "cancelled" ? ["is-failed", "Payment failed"] : ["is-pending", "Awaiting payment"];
    return <article key={o.id} className={"tb-card" + (age >= 30 && !["ready"].includes(o.status) ? " is-late" : age >= 15 && !["ready"].includes(o.status) ? " is-warm" : "")}>
      <header>
        <div className="tb-ref"><small>#</small>{shortRef(o.order_number)}</div>
        <div className="tb-age"><Clock3 size={13}/> {age < 1 ? "just now" : age + " min"}</div>
      </header>
      <div className="tb-who"><b>{o.customer_name}</b><span>{o.fulfilment_method === "delivery" ? <><Bike size={13}/> Delivery</> : <><ShoppingBag size={13}/> Collection</>}</span></div>
      <div className={"tb-pay " + pay[0]}><Wallet size={13}/> {pay[1]}</div>
      <ul className="tb-items">{o.order_items?.map((item, i) => <li key={i}><b>{item.quantity}×</b><div><span>{item.name}</span>{Array.isArray(item.options) && item.options.length > 0 && <em>{item.options.map((opt) => opt.choice).filter(Boolean).join(" · ")}</em>}{item.item_note && <em className="tb-note">“{item.item_note}”</em>}</div></li>)}</ul>
      {o.customer_note && <p className="tb-customer-note"><CircleAlert size={13}/> {o.customer_note}</p>}
      {o.fulfilment_method === "delivery" && o.delivery_address && <p className="tb-address">{o.delivery_address}</p>}
      {role !== "staff" && logs.filter((l) => l.order_id === o.id).slice(0, 2).map((l) => <small key={l.id} className="tb-log">{l.channel.toUpperCase()} update {l.delivery_status === "sent" ? "sent" : l.delivery_status === "failed" ? "failed: use WhatsApp" : "not configured"}</small>)}
      <div className="tb-total"><span>Total</span><b>{money(Number(o.total))}</b></div>
      {action && <button type="button" className={"tb-primary tb-" + action.next} disabled={busy || action.blocked} onClick={() => action.next === "collect" ? onCollect(o) : void onStatus(o, action.next)}>{action.next === "collect" && o.has_collection_code ? <KeyRound size={17}/> : null}{action.label}</button>}
      {action?.blocked && <small className="tb-hint">{role === "staff" ? "Ask a manager to confirm payment before cooking." : "Payment not confirmed. Record a counter payment if the customer paid in store."}</small>}
      <div className="tb-secondary">
        <button type="button" onClick={() => setChat(o)}><MessageCircle size={15}/> WhatsApp</button>
        {role !== "staff" && !paidLike(o) && o.status !== "cancelled" && <button type="button" onClick={() => void counterPayment(o)}><Wallet size={15}/> Paid at counter</button>}
        {!["ready", "completed", "cancelled"].includes(o.status) && <button type="button" className="is-danger" onClick={() => void cancel(o)}><X size={15}/> Cancel</button>}
      </div>
    </article>;
  }

  return <div className="tb-board">
    <div className="tb-stats">
      <div><span>Live orders</span><b>{stats.live}</b></div>
      <div className={stats.ready ? "is-hot" : ""}><span>Ready to hand over</span><b>{stats.ready}</b></div>
      <div className={stats.unpaid ? "is-warn" : ""}><span>Awaiting payment</span><b>{stats.unpaid}</b></div>
      <div><span>Collected today</span><b>{stats.today}</b></div>
      {role !== "staff" && <div><span>Paid today</span><b>{money(stats.takings)}</b></div>}
    </div>
    <div className="tb-toolbar">
      <label className="tb-search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find order number, name or phone"/></label>
      <div className="tb-chips">{(["all", "collection", "delivery"] as const).map((m) => <button type="button" key={m} className={mode === m ? "is-on" : ""} onClick={() => setMode(m)}>{m === "all" ? "All" : m === "collection" ? "Collection" : "Delivery"}</button>)}</div>
      <button type="button" className="tb-sound" onClick={toggleSound} aria-pressed={sound}>{sound ? <BellRing size={16}/> : <BellOff size={16}/>} {sound ? "Alerts on" : "Alerts off"}</button>
    </div>
    <div className="tb-column-tabs">{COLUMNS.map((c) => <button type="button" key={c.key} className={mobileColumn === c.key ? "is-on" : ""} onClick={() => setMobileColumn(c.key)}>{c.title}<b>{filtered.filter((o) => (c.statuses as readonly string[]).includes(o.status)).length}</b></button>)}</div>
    <div className="tb-columns">
      {COLUMNS.map((c) => {
        const list = filtered.filter((o) => (c.statuses as readonly string[]).includes(o.status)).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        const Icon = c.icon;
        return <section key={c.key} className={"tb-column tb-col-" + c.key + (mobileColumn === c.key ? " is-mobile-on" : "")}>
          <h3><Icon size={16}/> {c.title}<b>{list.length}</b></h3>
          {list.length ? list.map(card) : <p className="tb-empty">{c.key === "new" ? "No new orders. New orders appear here instantly with an alert." : "Nothing here right now."}</p>}
        </section>;
      })}
    </div>
    {done.length > 0 && <details className="tb-done"><summary>Finished today ({done.length})</summary><div>{done.map((o) => <div key={o.id} className="tb-done-row"><b>#{shortRef(o.order_number)}</b><span>{o.customer_name}</span><span>{o.status === "cancelled" ? "Cancelled" : o.collection_method === "manager_override" ? "Handed over (manager override)" : o.collection_method === "code" ? "Collected · code verified" : "Completed"}</span><span>{money(Number(o.total))}</span></div>)}</div></details>}
    {chat && <WhatsAppSheet order={chat} onClose={() => setChat(null)}/>}
  </div>;
}

function WhatsAppSheet({ order, onClose }: { order: BoardOrder; onClose: () => void }) {
  const options = templates(order);
  const [text, setText] = useState<string>(options[order.status === "ready" ? 2 : order.status === "preparing" ? 1 : 0][1]);
  const number = whatsappNumber(order.customer_phone);
  async function open() {
    window.open("https://wa.me/" + number + "?text=" + encodeURIComponent(text), "_blank", "noopener");
    if (supabase) await supabase.rpc("log_tem_order_contact", { p_order_id: order.id, p_detail: text.slice(0, 480) }).then(() => undefined, () => undefined);
    onClose();
  }
  return <div className="tb-sheet-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="tb-sheet" role="dialog" aria-modal="true" aria-label={"WhatsApp " + order.customer_name}>
      <header><div><span>WHATSAPP</span><h3>{order.customer_name}</h3><small>{order.customer_phone} · {order.order_number}</small></div><button type="button" onClick={onClose} aria-label="Close"><X size={18}/></button></header>
      <div className="tb-template-chips">{options.map(([label, body]) => <button type="button" key={label} className={text === body ? "is-on" : ""} onClick={() => setText(body)}>{label}</button>)}</div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={900}/>
      <p className="tb-sheet-note"><ShieldCheck size={13}/> Opens WhatsApp on this device with the message ready to send. Never ask customers for their collection code by message.</p>
      <button type="button" className="tb-primary tb-whatsapp" disabled={number.length < 9 || !text.trim()} onClick={() => void open()}><MessageCircle size={17}/> Open WhatsApp</button>
    </section>
  </div>;
}

// Counter hand-over: pick a ready order, key in the customer's 6-digit code.
export function CollectionDesk({ orders, role, preselect, onDone, notify, onStatus }: { orders: BoardOrder[]; role: Role; preselect: BoardOrder | null; onDone: () => Promise<void>; notify: (m: string) => void; onStatus: (order: BoardOrder, status: string) => Promise<void> }) {
  const ready = orders.filter((o) => o.status === "ready").sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const [selected, setSelected] = useState<string>(preselect?.id || "");
  const [code, setCode] = useState("");
  const [result, setResult] = useState<{ tone: "ok" | "bad" | "warn"; title: string; body: string } | null>(null);
  const [working, setWorking] = useState(false);
  useEffect(() => { if (preselect) { setSelected(preselect.id); setCode(""); setResult(null); } }, [preselect]);
  const order = ready.find((o) => o.id === selected) || null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!order || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (/^\d$/.test(e.key)) setCode((c) => (c + e.key).slice(0, 6));
      if (e.key === "Backspace") setCode((c) => c.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [order]);
  async function verify() {
    if (!supabase || !order || code.length !== 6) return;
    setWorking(true);
    const { data, error } = await supabase.rpc("verify_tem_collection", { p_order_id: order.id, p_code: code });
    setWorking(false);
    if (error) { setResult({ tone: "bad", title: "Could not check the code", body: /does not exist|schema cache/i.test(error.message) ? "Collection codes need the latest TEM database update (order lifecycle migration)." : error.message }); return; }
    const r = data as any;
    if (r?.ok) { setResult({ tone: "ok", title: "Code verified. Hand over the order.", body: `${order.order_number} for ${order.customer_name} is marked as collected.` }); setCode(""); await onDone(); return; }
    const reasons: Record<string, [string, string]> = {
      wrong_code: ["Wrong code. Do not hand over.", `Ask the customer to check the code on their phone. ${r?.attempts_left ?? 0} attempt(s) left before this order locks for 15 minutes.`],
      locked: ["Order locked for 15 minutes", "Too many wrong codes. This can be a sign of an attempt to collect someone else's order. Ask for ID and call a manager."],
      not_paid: ["Not paid", "Payment for this order has not been confirmed. Do not hand it over."],
      not_ready: ["Order not ready", "This order is not marked as ready."],
      already_collected: ["Already collected", "This order was already handed over. Do not hand it over again."],
      no_code: ["No code on this order", "This order was placed before collection codes. Check the order number and customer name."],
    };
    const [title, body] = reasons[r?.reason] || ["Not verified", "The code could not be verified."];
    setResult({ tone: r?.reason === "wrong_code" ? "warn" : "bad", title, body });
    setCode("");
  }
  async function override() {
    if (!supabase || !order) return;
    const reason = window.prompt("Manager override. The customer cannot show their code.\nRecord what you checked (e.g. ID and phone number match):", "");
    if (!reason) return;
    const { error } = await supabase.rpc("override_tem_collection", { p_order_id: order.id, p_reason: reason });
    if (error) { notify(error.message); return; }
    setResult({ tone: "ok", title: "Handed over by manager override", body: "The override and your reason are recorded in the order history." });
    await onDone();
  }
  async function handOverWithoutCode() {
    if (!order || !window.confirm(`Hand over ${order.order_number} to ${order.customer_name}? Check the order number and name first.`)) return;
    await onStatus(order, "completed");
    setResult({ tone: "ok", title: "Handed over", body: `${order.order_number} is marked as completed.` });
  }
  return <div className="tb-desk">
    <section className="tb-desk-orders">
      <h3>Ready for hand-over <b>{ready.length}</b></h3>
      {ready.length ? ready.map((o) => <button type="button" key={o.id} className={"tb-desk-order" + (o.id === selected ? " is-on" : "")} onClick={() => { setSelected(o.id); setCode(""); setResult(null); }}>
        <strong>#{shortRef(o.order_number)}</strong><span>{o.customer_name}</span><small>{o.order_items?.reduce((s, i) => s + i.quantity, 0)} items · {paidLike(o) ? "Paid" : "Not paid"}</small>
      </button>) : <p className="tb-empty">No orders are waiting for collection.</p>}
    </section>
    <section className="tb-desk-pad">
      {!order ? <div className="tb-desk-placeholder"><KeyRound size={40}/><h3>Select a ready order</h3><p>Then ask the customer for the 6-digit collection code on their phone.</p></div> : <>
        <div className="tb-desk-head"><span>HANDING OVER</span><h3>#{shortRef(order.order_number)} · {order.customer_name}</h3><ul>{order.order_items?.map((i, k) => <li key={k}>{i.quantity}× {i.name}{Array.isArray(i.options) && i.options.length ? " (" + i.options.map((x) => x.choice).join(", ") + ")" : ""}</li>)}</ul></div>
        {order.has_collection_code ? <>
          <div className="tb-code-display" aria-live="polite">{Array.from({ length: 6 }).map((_, i) => <span key={i} className={code[i] ? "is-filled" : ""}>{code[i] || ""}</span>)}</div>
          <div className="tb-keypad">{["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"].map((k) => <button type="button" key={k} onClick={() => setCode((c) => k === "clear" ? "" : k === "back" ? c.slice(0, -1) : (c + k).slice(0, 6))} aria-label={k === "back" ? "Delete digit" : k === "clear" ? "Clear code" : k}>{k === "back" ? <Delete size={22}/> : k === "clear" ? "Clear" : k}</button>)}</div>
          <button type="button" className="tb-primary tb-collect" disabled={code.length !== 6 || working} onClick={() => void verify()}><ShieldCheck size={18}/> {working ? "Checking…" : "Verify & hand over"}</button>
          {role !== "staff" && <button type="button" className="tb-link" onClick={() => void override()}>Customer lost their code? Manager override</button>}
        </> : <div className="tb-desk-placeholder"><p>This order has no collection code (it was placed before codes were introduced). Confirm the order number and the customer&apos;s name before handing it over.</p><button type="button" className="tb-primary tb-collect" disabled={!paidLike(order)} onClick={() => void handOverWithoutCode()}><PackageCheck size={18}/> Hand over order</button></div>}
      </>}
      {result && <div className={"tb-result is-" + result.tone} role="status"><b>{result.title}</b><p>{result.body}</p></div>}
    </section>
  </div>;
}

// Quick sold-out switches for the whole team.
export function AvailabilityPanel({ products, role, onChanged, notify }: { products: BoardProduct[]; role: Role; onChanged: () => Promise<void>; notify: (m: string) => void }) {
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<string>("");
  const list = products.filter((p) => p.is_published && (!query.trim() || p.name.toLowerCase().includes(query.trim().toLowerCase())));
  async function toggle(p: BoardProduct) {
    if (!supabase) return;
    setPending(p.id);
    let { error } = await supabase.rpc("set_tem_product_availability", { p_product_id: p.id, p_available: !p.is_available });
    if (error && /does not exist|schema cache/i.test(error.message) && role !== "staff") {
      ({ error } = await supabase.from("products").update({ is_available: !p.is_available }).eq("id", p.id));
    }
    setPending("");
    if (error) notify(/does not exist|schema cache/i.test(error.message) ? "Availability switches for staff need the latest TEM database update." : error.message);
    else { notify(`${p.name} is now ${p.is_available ? "sold out" : "available"}.`); await onChanged(); }
  }
  return <div className="tb-availability">
    <div className="tb-toolbar"><label className="tb-search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a menu item"/></label><span className="tb-avail-count">{products.filter((p) => p.is_published && !p.is_available).length} sold out</span></div>
    {list.length ? <div className="tb-avail-grid">{list.map((p) => <button type="button" key={p.id} className={"tb-avail-card" + (p.is_available ? "" : " is-off")} onClick={() => void toggle(p)} disabled={pending === p.id} aria-pressed={p.is_available}>
      {p.image_url ? <img src={p.image_url} alt="" loading="lazy"/> : <div className="tb-avail-ph"/>}
      <div><b>{p.name}</b><small>{money(Number(p.price))}</small></div>
      <span className="tb-switch"><i/></span><em>{pending === p.id ? "Saving…" : p.is_available ? "Available" : "Sold out"}</em>
    </button>)}</div> : <p className="tb-empty">No published menu items yet. Published items appear here so the team can mark them sold out.</p>}
  </div>;
}
