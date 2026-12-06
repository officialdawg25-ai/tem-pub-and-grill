import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":Deno.env.get("TEM_ALLOWED_ORIGIN")??"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
Deno.serve(async(req:Request)=>{if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return new Response(JSON.stringify({error:"Method not allowed"}),{status:405,headers:cors});
const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!key)return new Response(JSON.stringify({error:"Not configured"}),{status:503,headers:cors});
let body:any;try{body=await req.json()}catch{return new Response(JSON.stringify({error:"Invalid request"}),{status:400,headers:cors});}
if(typeof body.payment_id!=="string"||!/^[0-9a-f-]{36}$/i.test(body.payment_id))return new Response(JSON.stringify({error:"Invalid payment reference"}),{status:400,headers:cors});
const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}),{data,error}=await client.from("order_payments").select("status,orders(order_number,status,fulfilment_method,total)").eq("merchant_payment_id",body.payment_id).maybeSingle();
if(error||!data)return new Response(JSON.stringify({error:"Payment reference not found"}),{status:404,headers:cors});
const o=(data.orders as any)||{};
return new Response(JSON.stringify({status:data.status,order_number:o.order_number??null,order_status:o.status??null,fulfilment_method:o.fulfilment_method??null,total:o.total??null}),{status:200,headers:cors});});