import { createClient } from "npm:@supabase/supabase-js@2";
const ipRanges=[["197.97.145.144",28],["41.74.179.192",27],["102.216.36.0",28],["102.216.36.128",28],["144.126.193.139",32]] as const;
function ipv4Num(ip:string){const p=ip.split(".");if(p.length!==4||p.some(x=>!/^\d+$/.test(x)||Number(x)>255))return null;return p.reduce((n,x)=>(n*256+Number(x))>>>0,0)>>>0;}
function allowedIp(ip:string){const n=ipv4Num(ip);if(n===null)return false;return ipRanges.some(([base,bits])=>{const b=ipv4Num(base)!;const mask=bits===0?0:(0xffffffff<<(32-bits))>>>0;return(n&mask)===(b&mask);});}
const enc=(v:string)=>encodeURIComponent(v.trim()).replace(/%20/g,"+");
async function md5(value:string){const digest=await crypto.subtle.digest("MD5",new TextEncoder().encode(value));return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return new Response("Method not allowed",{status:405});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),merchantId=Deno.env.get("PAYFAST_MERCHANT_ID"),passphrase=Deno.env.get("PAYFAST_PASSPHRASE")??"",mode=Deno.env.get("PAYFAST_MODE")??"sandbox";
 if(!url||!key||!merchantId)return new Response("Not configured",{status:503});
 const raw=await req.text(),params=new URLSearchParams(raw),data:Record<string,string>={};
 for(const [k,v] of params.entries())data[k]=v;
 if(!data.signature||data.merchant_id!==merchantId||!data.m_payment_id)return new Response("Invalid notification",{status:400});
 const ip=(req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||req.headers.get("x-forwarded-for")||"").split(",")[0].trim();
 if(mode==="live"&&!allowedIp(ip))return new Response("Untrusted source",{status:403});
 const unsigned=Object.entries(data).filter(([k,v])=>k!=="signature"&&v!=="").map(([k,v])=>k+"="+enc(v)).join("&");
 const expected=await md5(unsigned+(passphrase?"&passphrase="+enc(passphrase):""));
 if(expected!==data.signature)return new Response("Signature mismatch",{status:400});
 const validateHost=mode==="live"?"www.payfast.co.za":"sandbox.payfast.co.za";
 const validation=await fetch("https://"+validateHost+"/eng/query/validate",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:raw});
 if(!validation.ok||(await validation.text()).trim()!=="VALID")return new Response("PayFast validation failed",{status:400});
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:payment,error}=await client.from("order_payments").select("id,order_id,amount,status").eq("merchant_payment_id",data.m_payment_id).maybeSingle();
 if(error||!payment)return new Response("Unknown payment reference",{status:404});
 if(Math.abs(Number(payment.amount)-Number(data.amount_gross))>0.01)return new Response("Amount mismatch",{status:400});
 if(payment.status==="paid")return new Response("OK",{status:200});
 if(data.payment_status==="COMPLETE"){
  const {error:updateError}=await client.from("order_payments").update({status:"paid",provider_payment_id:data.pf_payment_id||null,provider_payload:data,verified_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",payment.id);
  if(updateError)return new Response("Could not update payment",{status:500});
  const {error:orderError}=await client.from("orders").update({payment_status:"paid"}).eq("id",payment.order_id);
  if(orderError)return new Response("Could not update order",{status:500});
 }else if(data.payment_status==="FAILED"){
  await client.from("order_payments").update({status:"failed",provider_payload:data,updated_at:new Date().toISOString()}).eq("id",payment.id);
  await client.from("orders").update({payment_status:"failed"}).eq("id",payment.order_id);
 }
 return new Response("OK",{status:200});
});
