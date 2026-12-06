import { useState, type FormEvent } from "react";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { supabase } from "../lib/supabase";
import { track } from "../lib/analytics";
import { optionExtra, saveOrder, type OptionSelection, type ProductOptionGroup } from "../lib/orders";

type Line = { product: { id: string; name?: string; price?: number; category?: string; options?: ProductOptionGroup[] }; quantity: number; options?: OptionSelection; note?: string };
const unitPrice=(line:Line)=>(line.product.price||0)+optionExtra(line.product.options,line.options);
export default function CheckoutForm({cart,collectionEnabled,deliveryEnabled,onBack,onOrderSaved}:{cart:Line[];collectionEnabled:boolean;deliveryEnabled:boolean;onBack:()=>void;onOrderSaved?:()=>void}) {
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
    if(!supabase){setError("Online checkout is not configured.");return;}
    if(!email.trim()){setError("Enter an email address for your PayFast payment receipt.");return;}
    if(!collectionEnabled&&!deliveryEnabled){setError("TEM has not enabled a fulfilment method yet.");return;}
    setBusy(true);setError("");
    const items=cart.map(line=>({item_id:line.product.id,item_name:line.product.name||line.product.id,item_category:line.product.category,price:unitPrice(line),quantity:line.quantity}));
    const value=Number(cart.reduce((sum,line)=>sum+unitPrice(line)*line.quantity,0).toFixed(2));
    track("begin_checkout",{currency:"ZAR",value,items});
    const {data,error:invokeError}=await supabase.functions.invoke("payfast-checkout",{body:{
      name,phone,email,fulfilment_method:fulfilment,address,note,return_origin:window.location.origin,
      items:cart.map(line=>({product_id:line.product.id,quantity:line.quantity,options:line.options||{},note:line.note||""}))
    }});
    if(invokeError||data?.error||!data?.payment?.action||!data?.payment?.fields) {
      setError(data?.error||invokeError?.message||"We could not start your payment. Please try again.");
      setBusy(false);return;
    }
    // The server has created the order; payment is confirmed later via PayFast ITN.
    // Keep the order reference and one-time collection code on this device, before
    // leaving for PayFast, so the customer can show it at the counter later.
    if(data.order?.order_id&&data.order?.order_number){
      saveOrder({ref:String(data.order.order_id),order_number:String(data.order.order_number),code:typeof data.order.collection_code==="string"?data.order.collection_code:null,total:Number(data.order.total)||value,fulfilment:fulfilment,created:Date.now()});
      onOrderSaved?.();
    }
    track("order_submission",{order_number:data.order?.order_number,fulfilment_method:fulfilment,currency:"ZAR",value});
    const form=document.createElement("form");
    form.method="POST";
    form.action=data.payment.action;
    form.style.display="none";
    for(const [key,value] of Object.entries(data.payment.fields as Record<string,string>)){
      const input=document.createElement("input");
      input.type="hidden";input.name=key;input.value=value;form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
  }
  return <form className="checkout-form" onSubmit={submit}>
    <div className="checkout-heading"><div><span className="section-kicker">SECURE CHECKOUT</span><h3>Let's get it <em>to you.</em></h3></div><button type="button" className="text-link dark-link" onClick={onBack}>Close</button></div>
    <label>Your name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name"/></label>
    <label>Phone number<input value={phone} onChange={e=>setPhone(e.target.value)} required type="tel" maxLength={30} autoComplete="tel"/></label>
    <label>Email address<input value={email} onChange={e=>setEmail(e.target.value)} required type="email" maxLength={254} autoComplete="email"/></label>
    <label>How would you like your order?<select value={fulfilment} onChange={e=>setFulfilment(e.target.value)}>{collectionEnabled && <option value="collection">Collect from TEM</option>}{deliveryEnabled && <option value="delivery">Delivery</option>}</select></label>
    {fulfilment==="delivery" && <label>Delivery address<textarea value={address} onChange={e=>setAddress(e.target.value)} required minLength={8} maxLength={500} rows={2}/></label>}
    <label>Anything we should know? <span className="optional-label">OPTIONAL</span><textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={1000} rows={2}/></label>
    {error && <p className="checkout-error" role="alert">{error}</p>}
    <p className="checkout-disclaimer">After payment you will get a private 6-digit collection code. Show it to the cashier when you collect; it keeps your order from being handed to anyone else. You will be redirected to PayFast's secure payment page. TEM only marks an order as paid after its server verifies PayFast's transaction notification.</p>
    <button className="button button-dark full-button" disabled={busy}>{busy?"Connecting to PayFast…":"Continue to PayFast"} <LockKeyhole size={14}/><ArrowRight size={16}/></button>
  </form>;
}
