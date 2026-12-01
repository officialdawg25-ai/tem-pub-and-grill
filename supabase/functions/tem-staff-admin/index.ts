import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

function cors(req:Request){const origin=req.headers.get("Origin")||"";const allowed=origin==="https://tem-pub-and-grill.pages.dev"||origin==="https://tem-pub-and-grill-preview.pages.dev"||origin.endsWith(".tem-pub-and-grill-preview.pages.dev")||origin===Deno.env.get("TEM_ALLOWED_ORIGIN");return {"Access-Control-Allow-Origin":allowed?origin:"https://tem-pub-and-grill.pages.dev","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};}
const reply=(status:number,body:Record<string,unknown>,headers:Record<string,string>)=>new Response(JSON.stringify(body),{status,headers});

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors(req)});
 const responseHeaders=cors(req);
 const requestOrigin=req.headers.get("Origin")||"";
 if(responseHeaders["Access-Control-Allow-Origin"]!==requestOrigin)return reply(403,{error:"This TEM portal origin is not authorised."},responseHeaders);
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"},responseHeaders);
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anonKey=Deno.env.get("SUPABASE_ANON_KEY");
 if(!url||!serviceKey||!anonKey)return reply(503,{error:"Staff invitation service is not configured."},responseHeaders);
 const bearer=req.headers.get("Authorization")||"";
 const token=bearer.replace(/^Bearer\s+/i,"");
 if(!token)return reply(401,{error:"Sign in required."},responseHeaders);
 const authClient=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:authData,error:authError}=await authClient.auth.getUser(token);
 if(authError||!authData.user)return reply(401,{error:"Your session is invalid or expired."},responseHeaders);
 const {data:claimsData,error:claimsError}=await authClient.auth.getClaims(token);
 if(claimsError||claimsData?.claims?.aal!=="aal2")return reply(403,{error:"Complete authenticator verification before using TEM management actions."},responseHeaders);
 const {data:claimsData,error:claimsError}=await authClient.auth.getClaims(token);
 if(claimsError||claimsData?.claims?.aal!=="aal2")return reply(403,{error:"Complete authenticator verification before using TEM management actions."},responseHeaders);
 const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:actor,error:actorError}=await admin.from("staff_members").select("role,is_active").eq("user_id",authData.user.id).maybeSingle();
 if(actorError||!actor?.is_active||actor.role!=="owner")return reply(403,{error:"Only the TEM owner can invite staff or managers."},responseHeaders);
 let body:Record<string,unknown>;try{body=await req.json()}catch{return reply(400,{error:"Invalid request."},responseHeaders);}
 if(body.action!=="invite")return reply(400,{error:"Unsupported action."},responseHeaders);
 const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
 const name=typeof body.display_name==="string"?body.display_name.trim().slice(0,100):"";
 const role=body.role==="manager"?"manager":body.role==="staff"?"staff":null;
 if(!/^\S+@\S+\.\S+$/.test(email)||!name||!role)return reply(400,{error:"Enter a valid email, display name and permitted role."},responseHeaders);
 const redirectTo=requestOrigin.replace(/\/$/,"")+"/staff";
 const {data:invite,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{redirectTo,data:{display_name:name}});
 if(inviteError||!invite.user)return reply(400,{error:inviteError?.message||"Could not send the invitation. Check the Auth email delivery configuration."},responseHeaders);
 const {error:insertError}=await admin.from("staff_members").insert({user_id:invite.user.id,role,display_name:name,is_active:true});
 if(insertError){await admin.auth.admin.deleteUser(invite.user.id);return reply(500,{error:"Invitation was created but staff access could not be recorded. Contact the TEM owner before retrying."},responseHeaders);}
 return reply(200,{ok:true,invited_email:email,role,message:"Invitation sent. The invited person must accept it and complete authenticator setup."},responseHeaders);
});
