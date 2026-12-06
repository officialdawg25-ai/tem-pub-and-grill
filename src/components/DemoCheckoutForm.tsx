import { useState, type FormEvent } from "react";
import { ArrowRight, ArrowLeft, ShieldCheck } from "lucide-react";

export default function DemoCheckoutForm({
  collectionEnabled,
  deliveryEnabled,
  onBack,
}: {
  collectionEnabled: boolean;
  deliveryEnabled: boolean;
  onBack: () => void;
}) {
  const [name,setName]=useState("");
  const [phone,setPhone]=useState("");
  const [email,setEmail]=useState("");
  const [note,setNote]=useState("");
  const [fulfilment,setFulfilment]=useState(collectionEnabled ? "collection" : "delivery");
  const [address,setAddress]=useState("");
  const [reviewed,setReviewed]=useState(false);
  const [error,setError]=useState("");

  function submit(event:FormEvent) {
    event.preventDefault();
    if(name.trim().length<2){setError("Enter your name to preview checkout.");return;}
    if(phone.trim().length<7){setError("Enter a valid contact number to preview checkout.");return;}
    if(deliveryEnabled && fulfilment==="delivery" && address.trim().length<8){setError("Enter a delivery address.");return;}
    setError("");
    setReviewed(true);
  }

  if(reviewed) return <section className="demo-checkout-reviewed" aria-live="polite">
    <span className="demo-checkout-icon"><ShieldCheck size={19}/></span>
    <span className="section-kicker">CHECKOUT PREVIEW COMPLETE</span>
    <h3>That's how it <em>would work.</em></h3>
    <p>Your details have only been used in this browser to demonstrate the checkout experience. No order was submitted, no details were transmitted and no payment was taken.</p>
    <button type="button" className="button button-dark full-button" onClick={onBack}><ArrowLeft size={15}/> Back to basket</button>
  </section>;

  return <form className="checkout-form demo-checkout-form" onSubmit={submit}>
    <div className="checkout-heading"><div><span className="section-kicker">DEMONSTRATION CHECKOUT</span><h3>Review your <em>details.</em></h3></div><button type="button" className="text-link dark-link" onClick={onBack}>Back</button></div>
    <label>Your name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name"/></label>
    <label>Phone number<input value={phone} onChange={e=>setPhone(e.target.value)} required type="tel" maxLength={30} autoComplete="tel"/></label>
    <label>Email address <span className="optional-label">OPTIONAL</span><input value={email} onChange={e=>setEmail(e.target.value)} type="email" maxLength={254} autoComplete="email"/></label>
    {(collectionEnabled||deliveryEnabled) ? <label>Fulfilment method<select value={fulfilment} onChange={e=>setFulfilment(e.target.value)}>{collectionEnabled&&<option value="collection">Collection</option>}{deliveryEnabled&&<option value="delivery">Delivery</option>}</select></label> : <p className="checkout-fulfilment-note">Collection and delivery have not yet been configured by TEM. This preview will show those choices once the owner confirms the service.</p>}
    {deliveryEnabled&&fulfilment==="delivery"&&<label>Delivery address<textarea value={address} onChange={e=>setAddress(e.target.value)} required minLength={8} maxLength={500} rows={2}/></label>}
    <label>Special instructions <span className="optional-label">OPTIONAL</span><textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={1000} rows={2}/></label>
    {error&&<p className="checkout-error" role="alert">{error}</p>}
    <p className="checkout-disclaimer">Preview only. This form does not create an order or process a payment.</p>
    <button className="button button-dark full-button" type="submit">Review checkout <ArrowRight size={16}/></button>
  </form>;
}
