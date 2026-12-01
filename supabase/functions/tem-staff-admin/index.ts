import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const origin = Deno.env.get("TEM_ALLOWED_ORIGIN") ?? "*";
const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers});

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anonKey=Deno.env.get("SUPABASE_ANON_KEY");
 if(!url||!serviceKey||!anonKey)return reply(503,{error:"Staff invitation service is not configured."});
 const bearer=req.headers.get("Authorization")||"";
 const token=bearer.replace(/^Bearer\s+/i,"");
 if(!token)return reply(401,{error:"Sign in required."});
 const authClient=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:authData,error:authError}=await authClient.auth.getUser(token);
 if(authError||!authData.user)return reply(401,{error:"Your session is invalid or expired."});
 const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:actor,error:actorError}=await admin.from("staff_members").select("role,is_active").eq("user_id",authData.user.id).maybeSingle();
 if(actorError||!actor?.is_active||actor.role!=="owner")return reply(403,{error:"Only the TEM owner can invite staff or managers."});
 let body:Record<string,unknown>;try{body=await req.json()}catch{return reply(400,{error:"Invalid request."});}
 if(body.action!=="invite")return reply(400,{error:"Unsupported action."});
 const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
 const name=typeof body.display_name==="string"?body.display_name.trim().slice(0,100):"";
 const role=body.role==="manager"?"manager":body.role==="staff"?"staff":null;
 if(!/^\S+@\S+\.\S+$/.test(email)||!name||!role)return reply(400,{error:"Enter a valid email, display name and permitted role."});
 const redirectTo=(Deno.env.get("TEM_ALLOWED_ORIGIN")||"https://tem-pub-and-grill.pages.dev").replace(/\/$/,"")+"/staff";
 const {data:invite,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{redirectTo,data:{display_name:name}});
 if(inviteError||!invite.user)return reply(400,{error:inviteError?.message||"Could not send the invitation. Check the Auth email delivery configuration."});
 const {error:insertError}=await admin.from("staff_members").insert({user_id:invite.user.id,role,display_name:name,is_active:true});
 if(insertError){await admin.auth.admin.deleteUser(invite.user.id);return reply(500,{error:"Invitation was created but staff access could not be recorded. Contact the TEM owner before retrying."});}
 return reply(200,{ok:true,invited_email:email,role,message:"Invitation sent. The invited person must accept it and complete authenticator setup."});
});
