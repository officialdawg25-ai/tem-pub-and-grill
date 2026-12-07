import { createClient } from "npm:@supabase/supabase-js@2";
import { corsFor, isAllowedOrigin } from "../_shared/origins.ts";
import { checkoutSignature } from "../_shared/payfast.ts";
Deno.serve(async(req:Request)=>{const cors=corsFor(req);const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers:cors});if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),merchantId=Deno.env.get("PAYFAST_MERCHANT_ID"),merchantKey=Deno.env.get("PAYFAST_MERCHANT_KEY"),passphrase=Deno.env.get("PAYFAST_PASSPHRASE")??"",mode=(Deno.env.get("PAYFAST_MODE")??"sandbox").trim().toLowerCase();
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
try { const parsed=new URL(returnOrigin); if(isAllowedOrigin(parsed.origin))safeOrigin=parsed.origin; } catch {}
if(!safeOrigin)return reply(400,{error:"This TEM checkout address is not authorised for payment returns."});
const amount=Number(order.total).toFixed(2),paymentId=String(order.order_id);
const {error:paymentError}=await client.from("order_payments").insert({order_id:order.order_id,provider:"payfast",status:"pending",merchant_payment_id:paymentId,amount,currency:order.currency||"ZAR"});
if(paymentError){await client.from("orders").update({payment_status:"failed"}).eq("id",order.order_id);return reply(500,{error:"We could not initialise payment for this order."});}
await client.from("orders").update({payment_status:"pending"}).eq("id",order.order_id);
const parts=body.name.trim().split(/\s+/),first=parts.shift()||"Customer",last=parts.join(" ")||first;
const origin=safeOrigin+"/";
const fields:Record<string,string>={merchant_id:merchantId,merchant_key:merchantKey,return_url:origin+"?payment=return&ref="+paymentId,cancel_url:origin+"?payment=cancel&ref="+paymentId,notify_url:(Deno.env.get("PAYFAST_NOTIFY_URL")||url+"/functions/v1/payfast-itn"),name_first:first.slice(0,100),name_last:last.slice(0,100),email_address:String(body.email).trim(),m_payment_id:paymentId,amount,item_name:("TEM order "+order.order_number).slice(0,100),item_description:"TEM Pub & Grill online order"};
fields.signature=checkoutSignature(fields,passphrase);
const host=mode==="live"?"www.payfast.co.za":"sandbox.payfast.co.za";
return reply(200,{payment:{action:"https://"+host+"/eng/process",fields},order:{order_number:order.order_number,order_id:order.order_id,total:order.total,collection_code:order.collection_code??null}});
});