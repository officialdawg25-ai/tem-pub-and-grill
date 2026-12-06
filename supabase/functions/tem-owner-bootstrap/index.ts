import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

function cors(req:Request){const origin=req.headers.get("Origin")||"";const allowed=origin==="https://tem-pub-and-grill.pages.dev"||origin==="https://tem-pub-and-grill-preview.pages.dev"||origin.endsWith(".tem-pub-and-grill-preview.pages.dev")||origin===Deno.env.get("TEM_ALLOWED_ORIGIN");return {"Access-Control-Allow-Origin":allowed?origin:"https://tem-pub-and-grill.pages.dev","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};}
const reply=(status:number,body:Record<string,unknown>,headers:Record<string,string>)=>new Response(JSON.stringify(body),{status,headers});
function safeEqual(a:string,b:string){const x=new TextEncoder().encode(a),y=new TextEncoder().encode(b);if(x.length!==y.length)return false;let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors(req)});
 const headers=cors(req),origin=req.headers.get("Origin")||"";
 if(headers["Access-Control-Allow-Origin"]!==origin)return reply(403,{error:"This TEM portal origin is not authorised."},headers);
 if(req.method!=="POST")return reply(405,{error:"Method not allowed."},headers);
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),bootstrapSecret=Deno.env.get("TEM_OWNER_BOOTSTRAP_TOKEN");
 if(!url||!serviceKey)return reply(503,{error:"Owner bootstrap service is not configured."},headers);
 const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 let body:Record<string,unknown>;try{body=await req.json()}catch{return reply(400,{error:"Invalid request."},headers);}
 const {count,error:countError}=await admin.from("staff_members").select("user_id",{count:"exact",head:true}).eq("role","owner");
 if(countError)return reply(500,{error:"Could not verify owner setup state."},headers);
 if(body.action==="status")return reply(200,{available:(count||0)===0,token_configured:Boolean(bootstrapSecret)},headers);
 if(body.action!=="claim")return reply(400,{error:"Unsupported action."},headers);
 if((count||0)>0)return reply(409,{error:"A TEM owner is already registered. Use the normal admin sign-in."},headers);
 if(!bootstrapSecret||typeof body.token!=="string"||!safeEqual(body.token,bootstrapSecret))return reply(403,{error:"The one-time owner setup token is invalid or not configured."},headers);
 const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
 const name=typeof body.display_name==="string"?body.display_name.trim().slice(0,100):"";
 if(!/^\S+@\S+\.\S+$/.test(email)||name.length<2)return reply(400,{error:"Enter a valid owner name and email address."},headers);
 const {data:list,error:listError}=await admin.auth.admin.listUsers({page:1,perPage:1000});
 if(listError)return reply(500,{error:"Could not check existing authentication accounts."},headers);
 let user=list.users.find(u=>u.email?.toLowerCase()===email);
 let invited=false;
 if(!user){
  const redirectTo=origin.replace(/\/$/,"")+"/set-password?portal=admin";
  const {data:invite,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{redirectTo,data:{display_name:name}});
  if(inviteError||!invite.user)return reply(400,{error:inviteError?.message||"Owner invitation could not be sent. Check Supabase Auth email delivery and redirect URL settings."},headers);
  user=invite.user;invited=true;
 }
 const {error:insertError}=await admin.from("staff_members").insert({user_id:user.id,role:"owner",display_name:name,is_active:true});
 if(insertError){if(invited)await admin.auth.admin.deleteUser(user.id);return reply(500,{error:"Owner membership could not be created. Contact the project administrator before retrying."},headers);}
 return reply(200,{ok:true,email,invitation_sent:invited,message:invited?"Owner invitation sent. Accept it, set a password, then sign in and enrol an authenticator.":"Existing Auth account has been registered as the first TEM owner. Sign in and enrol an authenticator."},headers);
});
