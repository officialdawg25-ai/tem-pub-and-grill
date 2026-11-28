import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { supabase } from "../lib/supabase";

type Line = { product: { id: string }; quantity: number };
export default function CheckoutForm({cart,collectionEnabled,deliveryEnabled,onBack,onSuccess}:{cart:Line[];collectionEnabled:boolean;deliveryEnabled:boolean;onBack:()=>void;onSuccess:(result:any)=>void}) {
  const [name,setName]=useState("");
  const [phone,setPhone]=useState("");
  const [email,setEmail]=useState("");
  const [fulfilment,setFulfilment]=useState(collectionEnabled ? "collection" : "delivery");
  const [address,setAddress]=useState("");
  const [note,setNote]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function submit(e:FormEvent) {
    e.preventDefault();
    if(!supabase){setError("Ordering is not configured.");return;}
    if(!collectionEnabled&&!deliveryEnabled){setError("TEM has not enabled a fulfilment method yet.");return;}
    setBusy(true);setError("");
    const {data,error:invokeError}=await supabase.functions.invoke("create-order",{body:{
      name,phone,email,fulfilment_method:fulfilment,address,note,
      items:cart.map(line=>({product_id:line.product.id,quantity:line.quantity}))
    }});
    if(invokeError||data?.error||!data?.order?.order_number) {
      setError(data?.error||invokeError?.message||"We could not submit your order. Please try again.");
      setBusy(false);return;
    }
    onSuccess(data.order);setBusy(false);
  }
  return <form className="checkout-form" onSubmit={submit}>
    <div className="checkout-heading"><div><span className="section-kicker">THE NEXT STEP</span><h3>Let's get it <em>to you.</em></h3></div><button type="button" className="text-link dark-link" onClick={onBack}>Close</button></div>
    <label>Your name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name"/></label>
    <label>Phone number<input value={phone} onChange={e=>setPhone(e.target.value)} required type="tel" maxLength={30} autoComplete="tel"/></label>
    <label>Email address <span className="optional-label">OPTIONAL</span><input value={email} onChange={e=>setEmail(e.target.value)} type="email" maxLength={254} autoComplete="email"/></label>
    <label>How would you like your order?<select value={fulfilment} onChange={e=>setFulfilment(e.target.value)}>{collectionEnabled && <option value="collection">Collect from TEM</option>}{deliveryEnabled && <option value="delivery">Delivery</option>}</select></label>
    {fulfilment==="delivery" && <label>Delivery address<textarea value={address} onChange={e=>setAddress(e.target.value)} required minLength={8} maxLength={500} rows={2}/></label>}
    <label>Anything we should know? <span className="optional-label">OPTIONAL</span><textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={1000} rows={2}/></label>
    {error && <p className="checkout-error" role="alert">{error}</p>}
    <p className="checkout-disclaimer">Submitting sends your order details to TEM. Payment is not taken online. TEM will confirm availability and the final fulfilment details with you.</p>
    <button className="button button-dark full-button" disabled={busy}>{busy?"Submitting…":"Submit order"} <ArrowRight size={16}/></button>
  </form>;
}
