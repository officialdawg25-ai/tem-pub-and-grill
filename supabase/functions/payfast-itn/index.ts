import { createClient } from "npm:@supabase/supabase-js@2";
import { isPayFastSource, itnSignatureValid } from "../_shared/payfast.ts";
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return new Response("Method not allowed",{status:405});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),merchantId=Deno.env.get("PAYFAST_MERCHANT_ID"),passphrase=Deno.env.get("PAYFAST_PASSPHRASE")??"",mode=(Deno.env.get("PAYFAST_MODE")??"sandbox").trim().toLowerCase();
 if(!url||!key||!merchantId)return new Response("Not configured",{status:503});
 const raw=await req.text(),params=new URLSearchParams(raw),data:Record<string,string>={};
 for(const [k,v] of params.entries())data[k]=v;
 if(!data.signature||data.merchant_id!==merchantId||!data.m_payment_id)return new Response("Invalid notification",{status:400});
 const ip=(req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||req.headers.get("x-forwarded-for")||"").split(",")[0].trim();
 if(mode==="live"&&!(await isPayFastSource(ip)))return new Response("Untrusted source",{status:403});
 if(!itnSignatureValid(raw,passphrase))return new Response("Signature mismatch",{status:400});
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
 }else if(data.payment_status==="FAILED"||data.payment_status==="CANCELLED"){
  const next=data.payment_status==="FAILED"?"failed":"cancelled";
  await client.from("order_payments").update({status:next,provider_payload:data,updated_at:new Date().toISOString()}).eq("id",payment.id);
  await client.from("orders").update({payment_status:next}).eq("id",payment.order_id);
 }
 return new Response("OK",{status:200});
});
