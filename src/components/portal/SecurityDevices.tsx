import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Copy, KeyRound, Plus, ShieldCheck, Smartphone, Trash2, X } from "lucide-react";
import { supabase } from "../../lib/supabase";

type Factor = { id: string; friendly_name?: string | null; status: string; created_at?: string; updated_at?: string };

// Supabase returns the TOTP QR as raw SVG markup.
const qrSrc = (value: string) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^data:image\//i.test(raw) || /^https?:\/\//i.test(raw)) return raw;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(raw.replace(/^<\?xml[^>]*>\s*/i, ""));
};
const fmt = (iso?: string) => iso ? new Date(iso).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "";

// Self-service authenticator devices: add a second phone, name each one, remove
// old or lost ones. The last working device can't be removed (it would lock the
// account out of the portal).
export function SecurityDevices({ notify }: { notify: (m: string) => void }) {
  const [factors, setFactors] = useState<Factor[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState<null | { stage: "name" | "scan"; name: string; id?: string; qr?: string; secret?: string; code: string; error?: string; busy?: boolean }>(null);
  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const { data, error } = await supabase.auth.mfa.listFactors();
    setLoading(false);
    if (error) { notify("Authenticators could not be loaded: " + error.message); return; }
    setFactors(((data?.all || []) as Factor[]).filter((f: any) => (f.factor_type || "totp") === "totp"));
  }, [notify]);
  useEffect(() => { void load(); }, [load]);
  const verified = factors.filter((f) => f.status === "verified");
  const unfinished = factors.filter((f) => f.status !== "verified");

  async function startAdd(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !adding) return;
    const name = adding.name.trim().slice(0, 40);
    if (name.length < 2) { setAdding({ ...adding, error: "Give this device a name, e.g. “Thabo's Samsung”." }); return; }
    if (factors.some((f) => (f.friendly_name || "").toLowerCase() === name.toLowerCase())) { setAdding({ ...adding, error: "You already have a device with that name." }); return; }
    setAdding({ ...adding, busy: true, error: "" });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: name, issuer: "TEM Pub & Grill" });
    if (error || !data) { setAdding({ ...adding, busy: false, error: error?.message || "Could not create the setup key." }); return; }
    setAdding({ stage: "scan", name, id: data.id, qr: data.totp.qr_code, secret: data.totp.secret, code: "" });
  }
  async function confirmAdd(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !adding?.id) return;
    if (!/^\d{6}$/.test(adding.code)) { setAdding({ ...adding, error: "Enter the 6-digit code shown in the authenticator app." }); return; }
    setAdding({ ...adding, busy: true, error: "" });
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: adding.id, code: adding.code });
    if (error) { setAdding({ ...adding, busy: false, code: "", error: "That code didn't match. Wait for a fresh code and try again. Check the phone's time is set automatically." }); return; }
    notify(`“${adding.name}” is now a trusted authenticator.`);
    setAdding(null);
    await load();
  }
  async function cancelAdd() {
    if (supabase && adding?.id) await supabase.auth.mfa.unenroll({ factorId: adding.id }).catch(() => undefined);
    setAdding(null);
    await load();
  }
  async function remove(f: Factor) {
    if (!supabase) return;
    if (f.status === "verified" && verified.length <= 1) { notify("Add another authenticator first: you can't remove your only working device."); return; }
    if (!window.confirm(`Remove “${f.friendly_name || "Authenticator"}”? Codes from that device will stop working immediately.`)) return;
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
    if (error) { notify("Could not remove the device: " + error.message); return; }
    notify("Device removed.");
    await load();
  }

  return <div className="tp-security">
    <section className="tp-card">
      <div className="tp-card-head"><div><h2><ShieldCheck size={20}/> Authenticator devices</h2><p>Each phone with Google Authenticator, Microsoft Authenticator or a similar app can sign you in. Keep at least two, so a lost phone never locks you out.</p></div>
        {!adding && <button type="button" className="tp-btn tp-btn-primary" onClick={() => setAdding({ stage: "name", name: "", code: "" })}><Plus size={16}/> Add device</button>}</div>
      {loading ? <p className="tp-muted">Loading your devices…</p> : <ul className="tp-devices">
        {verified.map((f) => <li key={f.id}><span className="tp-device-icon"><Smartphone size={20}/></span><div><b>{f.friendly_name || "Authenticator"}</b><small>Added {fmt(f.created_at)} · Active</small></div><button type="button" className="tp-btn tp-btn-ghost is-danger" onClick={() => void remove(f)} disabled={verified.length <= 1} title={verified.length <= 1 ? "Your only device can't be removed" : "Remove device"}><Trash2 size={15}/> Remove</button></li>)}
        {unfinished.filter((f) => f.id !== adding?.id).map((f) => <li key={f.id} className="is-pending"><span className="tp-device-icon"><KeyRound size={20}/></span><div><b>{f.friendly_name || "Unfinished setup"}</b><small>Setup not finished · not usable</small></div><button type="button" className="tp-btn tp-btn-ghost" onClick={() => void remove(f)}><X size={15}/> Clear</button></li>)}
        {!verified.length && !unfinished.length && <li className="tp-muted">No devices yet.</li>}
      </ul>}
    </section>
    {adding && <section className="tp-card tp-add-device">
      <div className="tp-steps"><span className={adding.stage === "name" ? "is-on" : "is-done"}>1 Name it</span><span className={adding.stage === "scan" ? "is-on" : ""}>2 Scan &amp; confirm</span></div>
      {adding.stage === "name" ? <form onSubmit={startAdd}>
        <label className="tp-field">Device name<input autoFocus value={adding.name} maxLength={40} onChange={(e) => setAdding({ ...adding, name: e.target.value, error: "" })} placeholder="e.g. Counter tablet, Lerato's iPhone"/></label>
        {adding.error && <p className="tp-error" role="alert">{adding.error}</p>}
        <div className="tp-actions"><button type="button" className="tp-btn tp-btn-ghost" onClick={() => setAdding(null)}>Cancel</button><button className="tp-btn tp-btn-primary" disabled={adding.busy}>{adding.busy ? "Preparing…" : "Continue"}</button></div>
      </form> : <form onSubmit={confirmAdd} className="tp-scan">
        <div className="tp-qr">{adding.qr && <img src={qrSrc(adding.qr)} alt="Authenticator QR code"/>}</div>
        <div>
          <ol className="tp-howto"><li>Open your authenticator app on <b>{adding.name}</b>.</li><li>Tap <b>+</b> and scan this QR code.</li><li>Type the 6-digit code it shows.</li></ol>
          {adding.secret && <button type="button" className="tp-secret" onClick={() => { void navigator.clipboard?.writeText(adding.secret || ""); notify("Setup key copied."); }}><Copy size={14}/> Can't scan? Copy setup key <code>{adding.secret.replace(/(.{4})/g, "$1 ").trim()}</code></button>}
          <label className="tp-field">6-digit code<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={adding.code} onChange={(e) => setAdding({ ...adding, code: e.target.value.replace(/\D/g, "").slice(0, 6), error: "" })} className="tp-code-input" placeholder="••••••" autoFocus/></label>
          {adding.error && <p className="tp-error" role="alert">{adding.error}</p>}
          <div className="tp-actions"><button type="button" className="tp-btn tp-btn-ghost" onClick={() => void cancelAdd()}>Cancel</button><button className="tp-btn tp-btn-primary" disabled={adding.busy || adding.code.length !== 6}>{adding.busy ? "Checking…" : "Confirm device"}</button></div>
        </div>
      </form>}
    </section>}
  </div>;
}

// Owner view of a team member's devices (lost/replaced phones).
export function TeamDevices({ userId, name, notify }: { userId: string; name: string; notify: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const call = useCallback(async (body: Record<string, unknown>) => {
    if (!supabase) return null;
    const { data, error } = await supabase.functions.invoke("tem-staff-admin", { body });
    if (error || data?.error) { notify(data?.error || "This needs the latest staff-admin function deployed: " + (error?.message || "")); return null; }
    return data;
  }, [notify]);
  async function show() { setOpen(true); const data = await call({ action: "list_factors", user_id: userId }); setFactors(data?.factors || []); }
  async function remove(f: Factor) {
    if (!window.confirm(`Remove “${f.friendly_name || "Authenticator"}” from ${name}? They will set up a new authenticator at their next sign-in.`)) return;
    const data = await call({ action: "remove_factor", user_id: userId, factor_id: f.id });
    if (data?.ok) { notify(data.message || "Authenticator removed."); await show(); }
  }
  if (!open) return <button type="button" className="tp-btn tp-btn-ghost" onClick={() => void show()}><Smartphone size={14}/> Devices</button>;
  return <div className="tp-team-devices">
    {factors === null ? <small>Loading…</small> : factors.length ? factors.map((f) => <div key={f.id}><Smartphone size={14}/><span>{f.friendly_name || "Authenticator"}<small>{f.status === "verified" ? "Active" : "Unfinished"} · {fmt(f.created_at)}</small></span><button type="button" className="tp-btn tp-btn-ghost is-danger" onClick={() => void remove(f)}><Trash2 size={13}/></button></div>) : <small>No authenticators. They will be asked to add one at sign-in.</small>}
    <button type="button" className="tp-btn tp-btn-ghost" onClick={() => setOpen(false)}>Close</button>
  </div>;
}
