import { createClient } from "npm:@supabase/supabase-js@2";
const ipRanges=[["197.97.145.144",28],["41.74.179.192",27],["102.216.36.0",28],["102.216.36.128",28],["144.126.193.139",32]] as const;
function ipv4Num(ip:string){const p=ip.split(".");if(p.length!==4||p.some(x=>!/^\d+$/.test(x)||Number(x)>255))return null;return p.reduce((n,x)=>(n*256+Number(x))>>>0,0)>>>0;}
function allowedIp(ip:string){const n=ipv4Num(ip);if(n===null)return false;return ipRanges.some(([base,bits])=>{const b=ipv4Num(base)!;const mask=bits===0?0:(0xffffffff<<(32-bits))>>>0;return(n&mask)===(b&mask);});}
const enc=(v:string)=>encodeURIComponent(v.trim()).replace(/%20/g,"+");
// Synchronous MD5 (PayFast signatures). Web Crypto does not offer MD5, and the previous
// async version was compared without being awaited, so every notification was rejected.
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
 const expected=md5(unsigned+(passphrase?"&passphrase="+enc(passphrase):""));
 if(expected!==String(data.signature).toLowerCase())return new Response("Signature mismatch",{status:400});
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
  // Record the method separately so a database without the lifecycle migration still works.
  await client.from("orders").update({payment_method:"payfast"}).eq("id",payment.order_id);
  if(orderError)return new Response("Could not update order",{status:500});
 }else if(data.payment_status==="FAILED"){
  await client.from("order_payments").update({status:"failed",provider_payload:data,updated_at:new Date().toISOString()}).eq("id",payment.id);
  await client.from("orders").update({payment_status:"failed"}).eq("id",payment.order_id);
 }
 return new Response("OK",{status:200});
});
