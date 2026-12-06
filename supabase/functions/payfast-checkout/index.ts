import { createClient } from "npm:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": Deno.env.get("TEM_ALLOWED_ORIGIN") ?? "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:cors});
const enc=(v:string)=>encodeURIComponent(v.trim()).replace(/%20/g,"+");
function md5(input:string){
 const bytes=[...new TextEncoder().encode(input)],bitLength=BigInt(bytes.length)*8n;
 bytes.push(0x80);while(bytes.length%64!==56)bytes.push(0);
 for(let i=0n;i<8n;i++)bytes.push(Number((bitLength>>(8n*i))&255n));
 const shifts=[7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
 const k=Array.from({length:64},(_,i)=>Math.floor(Math.abs(Math.sin(i+1))*4294967296)>>>0);
 let a0=0x67452301,b0=0xefcdab89,c0=0x98badcfe,d0=0x10325476;
 const rot=(x:number,n:number)=>(x<<n)|(x>>>(32-n));
 for(let offset=0;offset<bytes.length;offset+=64){
  const m=Array.from({length:16},(_,i)=>(bytes[offset+i*4]|(bytes[offset+i*4+1]<<8)|(bytes[offset+i*4+2]<<16)|(bytes[offset+i*4+3]<<24))>>>0);
  let a=a0,b=b0,c=c0,d=d0;
  for(let i=0;i<64;i++){
   let f:number,g:number;
   if(i<16){f=(b&c)|(~b&d);g=i;}
   else if(i<32){f=(d&b)|(~d&c);g=(5*i+1)%16;}
   else if(i<48){f=b^c^d;g=(3*i+5)%16;}
   else{f=c^(b|~d);g=(7*i)%16;}
   const next=d;d=c;c=b;b=(b+rot((a+f+k[i]+m[g])>>>0,shifts[i]))>>>0;a=next;
  }
  a0=(a0+a)>>>0;b0=(b0+b)>>>0;c0=(c0+c)>>>0;d0=(d0+d)>>>0;
 }
 return [a0,b0,c0,d0].map(n=>[0,8,16,24].map(s=>((n>>>s)&255).toString(16).padStart(2,"0")).join("")).join("");
}
async function signature(fields:Record<string,string>,passphrase:string){const parts=Object.entries(fields).filter(([,v])=>v!=="").map(([k,v])=>k+"="+enc(v));if(passphrase)parts.push("passphrase="+enc(passphrase));return md5(parts.join("&"));}
Deno.serve(async(req:Request)=>{if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),merchantId=Deno.env.get("PAYFAST_MERCHANT_ID"),merchantKey=Deno.env.get("PAYFAST_MERCHANT_KEY"),passphrase=Deno.env.get("PAYFAST_PASSPHRASE")??"",mode=Deno.env.get("PAYFAST_MODE")??"sandbox";
if(!url||!key||!merchantId||!merchantKey)return reply(503,{error:"PayFast is selected but merchant credentials have not been configured by TEM."});
let body:Record<string,unknown>;try{body=await req.json()}catch{return reply(400,{error:"Invalid checkout request"});}
if(typeof body.name!=="string"||body.name.trim().length<2||typeof body.phone!=="string"||body.phone.replace(/[^0-9+]/g,"").length<7||typeof body.email!=="string"||!/^\S+@\S+\.\S+$/.test(body.email)||!Array.isArray(body.items)||body.items.length<1||body.items.length>20)return reply(400,{error:"Check your name, phone, email and basket."});
// Only forward the fields the database prices and validates itself.
const cleanItems=(body.items as unknown[]).map((raw)=>{const item=(raw&&typeof raw==="object"?raw:{}) as Record<string,unknown>;const options=item.options&&typeof item.options==="object"&&!Array.isArray(item.options)?item.options:{};return {product_id:item.product_id,quantity:item.quantity,options,note:typeof item.note==="string"?item.note.trim().slice(0,200):""};});
const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const {data:order,error}=await client.rpc("create_tem_order",{p_customer_name:body.name.trim(),p_customer_phone:body.phone.trim(),p_customer_email:body.email.trim(),p_items:cleanItems,p_fulfilment_method:body.fulfilment_method,p_delivery_address:typeof body.address==="string"?body.address.trim().slice(0,500):null,p_customer_note:typeof body.note==="string"?body.note.trim().slice(0,1000):null});
if(error||!order?.order_id)return reply(400,{error:error?.message&&/not enabled|not currently|no longer available|Please choose|Only one|preferences/i.test(error.message)?error.message:"We could not create your order. Please verify your basket and try again."});
const returnOrigin=typeof body.return_origin==="string"?body.return_origin:"";
let safeOrigin="";
try {
 const parsed=new URL(returnOrigin);
 const allowed=parsed.protocol==="https:"&&(parsed.hostname==="tem-pub-and-grill.pages.dev"||parsed.hostname==="tem-pub-and-grill-preview.pages.dev"||parsed.hostname.endsWith(".tem-pub-and-grill-preview.pages.dev")||parsed.origin===Deno.env.get("TEM_ALLOWED_ORIGIN"));
 if(allowed)safeOrigin=parsed.origin;
} catch {}
if(!safeOrigin)return reply(400,{error:"This TEM checkout address is not authorised for payment returns."});
const amount=Number(order.total).toFixed(2),paymentId=String(order.order_id);
const {error:paymentError}=await client.from("order_payments").insert({order_id:order.order_id,provider:"payfast",status:"pending",merchant_payment_id:paymentId,amount,currency:order.currency||"ZAR"});
if(paymentError){await client.from("orders").update({payment_status:"failed"}).eq("id",order.order_id);return reply(500,{error:"We could not initialise payment for this order."});}
await client.from("orders").update({payment_status:"pending"}).eq("id",order.order_id);
const parts=body.name.trim().split(/\s+/),first=parts.shift()||"Customer",last=parts.join(" ")||first;
const origin=safeOrigin+"/";
const fields:Record<string,string>={merchant_id:merchantId,merchant_key:merchantKey,return_url:origin+"?payment=return&ref="+paymentId,cancel_url:origin+"?payment=cancel&ref="+paymentId,notify_url:url+"/functions/v1/payfast-itn",name_first:first.slice(0,100),name_last:last.slice(0,100),email_address:String(body.email).trim(),m_payment_id:paymentId,amount,item_name:("TEM order "+order.order_number).slice(0,100),item_description:"TEM Pub & Grill online order"};
fields.signature=await signature(fields,passphrase);
const host=mode==="live"?"www.payfast.co.za":"sandbox.payfast.co.za";
return reply(200,{payment:{action:"https://"+host+"/eng/process",fields},order:{order_number:order.order_number,order_id:order.order_id,total:order.total,collection_code:order.collection_code??null}});
});