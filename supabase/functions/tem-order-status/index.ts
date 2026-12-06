import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const origin=Deno.env.get("TEM_ALLOWED_ORIGIN")??"*";
function cors(req:Request){const origin=req.headers.get("Origin")||"";const allowed=origin==="https://tem-pub-and-grill.pages.dev"||origin==="https://tem-pub-and-grill-preview.pages.dev"||origin.endsWith(".tem-pub-and-grill-preview.pages.dev")||origin===Deno.env.get("TEM_ALLOWED_ORIGIN");return {"Access-Control-Allow-Origin":allowed?origin:"https://tem-pub-and-grill.pages.dev","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};}
const reply=(status:number,body:Record<string,unknown>,headers:Record<string,string>)=>new Response(JSON.stringify(body),{status,headers});
const allowed:Record<string,string[]>={submitted:["received","confirmed","cancelled"],received:["confirmed","preparing","cancelled"],confirmed:["preparing","cancelled"],preparing:["ready","cancelled"],ready:["completed"],completed:[],cancelled:[]};
const escapeHtml=(s:string)=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]||c));
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors(req)});
 const responseHeaders=cors(req);const requestOrigin=req.headers.get("Origin")||"";
 if(responseHeaders["Access-Control-Allow-Origin"]!==requestOrigin)return reply(403,{error:"This TEM portal origin is not authorised."},responseHeaders);
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"},responseHeaders);
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anonKey=Deno.env.get("SUPABASE_ANON_KEY");
 if(!url||!serviceKey||!anonKey)return reply(503,{error:"Order operations are not configured."},responseHeaders);
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
 if(!token)return reply(401,{error:"Sign in required."},responseHeaders);
 const auth=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:authData,error:authError}=await auth.auth.getUser(token);
 if(authError||!authData.user)return reply(401,{error:"Your session is invalid or expired."},responseHeaders);
 const {data:claimsData,error:claimsError}=await auth.auth.getClaims(token);
 if(claimsError||claimsData?.claims?.aal!=="aal2")return reply(403,{error:"Complete authenticator verification before using TEM management actions."},responseHeaders);
 const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:member,error:memberError}=await db.from("staff_members").select("role,is_active").eq("user_id",authData.user.id).maybeSingle();
 if(memberError||!member?.is_active||!["owner","manager","staff"].includes(member.role))return reply(403,{error:"You do not have permission to update TEM orders."},responseHeaders);
 let body:Record<string,unknown>;try{body=await req.json()}catch{return reply(400,{error:"Invalid request."},responseHeaders);}
 const orderId=typeof body.order_id==="string"?body.order_id:"",next=typeof body.status==="string"?body.status:"";
 if(!/^[0-9a-f-]{36}$/i.test(orderId)||!Object.hasOwn(allowed,next))return reply(400,{error:"Invalid order or status."},responseHeaders);
 const {data:order,error:readError}=await db.from("orders").select("*").eq("id",orderId).maybeSingle();
 if(readError||!order)return reply(404,{error:"Order not found."},responseHeaders);
 if(!allowed[order.status]?.includes(next))return reply(409,{error:"This order status transition is not permitted."},responseHeaders);
 // Anti-fraud: an order protected by a collection code can only be handed over through
 // the code check (verify_tem_collection) or a recorded manager override.
 if(next==="completed"&&order.has_collection_code)return reply(409,{error:"Ask the customer for their 6-digit collection code and use Verify & hand over."},responseHeaders);
 if(next==="completed"&&!["paid","not_required"].includes(String(order.payment_status||"not_required")))return reply(409,{error:"This order is not marked as paid yet."},responseHeaders);
 const {error:updateError}=await db.from("orders").update({status:next,updated_at:new Date().toISOString()}).eq("id",orderId);
 if(updateError)return reply(500,{error:"Could not update order status."},responseHeaders);
 const {error:historyError}=await db.from("order_status_history").insert({order_id:orderId,from_status:order.status,to_status:next,changed_by:authData.user.id,note:"Updated by TEM "+member.role});
 if(historyError)return reply(500,{error:"Order updated, but its history entry could not be saved. Notify the owner."},responseHeaders);
 let notification:{sent:boolean;reason:string}={sent:false,reason:"not_ready"};
 if(next==="ready"){
  const apiKey=Deno.env.get("RESEND_API_KEY"),from=Deno.env.get("TEM_NOTIFICATION_FROM");
  if(!order.customer_email)notification={sent:false,reason:"no_email"};
  else if(!apiKey||!from){notification={sent:false,reason:"email_provider_not_configured"};await db.from("order_notification_log").insert({order_id:orderId,status:next,channel:"email",recipient:order.customer_email,delivery_status:"not_configured",error_message:"Resend API key or verified sender is not configured."});}
  else{
   const subject=order.fulfilment_method==="collection"?"Your TEM order is ready for collection":"Your TEM order is ready";
   const text="Hi "+order.customer_name+", your TEM Pub & Grill order "+order.order_number+" is ready. "+(order.fulfilment_method==="collection"?"You can now come and collect it.":"Our team will coordinate delivery with you.")+(order.has_collection_code?" Please have your 6-digit collection code ready: our team will ask for it before handing over your order. Never share it with anyone else.":"")+" Thank you for choosing TEM.";
   try{
    const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({from,to:[order.customer_email],subject,text,html:"<p>Hi "+escapeHtml(order.customer_name)+",</p><p>Your TEM Pub &amp; Grill order <strong>"+escapeHtml(order.order_number)+"</strong> is ready. "+(order.fulfilment_method==="collection"?"You can now come and collect it.":"Our team will coordinate delivery with you.")+"</p>"+(order.has_collection_code?"<p><strong>Have your 6-digit collection code ready.</strong> Our team will ask for it before handing over your order. Never share it with anyone else.</p>":"")+"<p>Thank you for choosing TEM.</p>"})});
    const result=await response.json().catch(()=>({}));
    if(response.ok){notification={sent:true,reason:"email_sent"};await db.from("order_notification_log").insert({order_id:orderId,status:next,channel:"email",recipient:order.customer_email,delivery_status:"sent",provider_reference:result.id||null});}
    else{notification={sent:false,reason:"email_delivery_failed"};await db.from("order_notification_log").insert({order_id:orderId,status:next,channel:"email",recipient:order.customer_email,delivery_status:"failed",error_message:String(result.message||"Provider rejected notification").slice(0,500)});}
   }catch(e){notification={sent:false,reason:"email_delivery_failed"};await db.from("order_notification_log").insert({order_id:orderId,status:next,channel:"email",recipient:order.customer_email,delivery_status:"failed",error_message:String(e).slice(0,500)});}
  }
 }
 return reply(200,{ok:true,order_number:order.order_number,status:next,notification},responseHeaders);
});
