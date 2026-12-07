import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, ClipboardList, Images, ImagePlus, KeyRound, LayoutDashboard, LogOut, Megaphone, PackageCheck, Plus, RefreshCw, Save, Settings, ShieldCheck, ToggleRight, Trash2, Upload, UtensilsCrossed, Users, X, Globe } from "lucide-react";
import { supabase, readAuthSetup, clearAuthSetup, moveSessionToStaffPortal } from "../lib/supabase";
import { AvailabilityPanel, CollectionDesk, OrderBoard, type BoardOrder } from "./portal/OrderBoard";
import { SecurityDevices, TeamDevices } from "./portal/SecurityDevices";
import { OptionsEditor, cleanOptions } from "./portal/OptionsEditor";
import { parseOptionGroups } from "../lib/orders";

function isVideoMediaUrl(value:string|null|undefined):boolean {
 if(!value)return false;
 try{return /\.(mp4|webm|mov|m4v)$/i.test(new URL(value,window.location.origin).pathname);}
 catch{return /\.(mp4|webm|mov|m4v)(?:[?#].*)?$/i.test(value);}
}
function ContentMediaPreview({url,alt="",controls=false}:{url:string;alt?:string;controls?:boolean}) {
 return isVideoMediaUrl(url)
  ? <video className={controls?"tem-content-video-preview":"tem-content-thumb"} src={url} muted playsInline controls={controls} preload="metadata"/>
  : <img className={controls?"tem-content-video-preview":"tem-content-thumb"} src={url} alt={alt} loading="lazy"/>;
}

type Role = "owner" | "manager" | "staff";
type Product = {id:string;category_id:string|null;slug:string;name:string;description:string;price:number;portion_label?:string|null;menu_group?:string|null;image_url:string|null;is_available:boolean;is_published:boolean;sort_order:number;updated_at?:string|null};
type Order = BoardOrder;
type ContentRow = {content_key:string;section:string;label:string;content:string;media_url:string|null;media_alt:string|null;is_published:boolean;updated_at?:string|null};
type Category = {id:string;slug:string;name:string;description?:string|null;sort_order?:number;is_published?:boolean};

const contentFields = [
 ["seo","seo.title","Browser page title","TEM Pub & Grill | Kitchen, Bakery & Pub"],
 ["seo","seo.description","Search description","Discover TEM Pub & Grill, explore the kitchen and bakery menu, and find your next good moment."],
 ["navigation","nav.kitchen","Kitchen navigation label","Kitchen & Grill"],
 ["navigation","nav.bakery","Bakery navigation label","The Bakery"],
 ["navigation","nav.bakery_all","Bakery collection navigation label","All bakery products"],
 ["navigation","nav.pub","Pub navigation label","TEM Pub"],
 ["navigation","nav.location","Location navigation label","Find TEM"],
 ["navigation","nav.events","Events navigation label","Events"],
 ["hero","hero.eyebrow","Hero eyebrow","THE KITCHEN IS ON · TEM PUB & GRILL"],
 ["hero","hero.title","Hero headline","Made over fire."],
 ["hero","hero.subline","Hero supporting line","STRAIGHT FROM THE GRILL. SERVED WITH CHARACTER."],
 ["hero","hero.story_pork","Hero story — pork & beef","Pork & beef. / Fire-kissed favourites."],
 ["hero","hero.story_chicken","Hero story — chicken","Chicken from the grill. / Cooked for the craving."],
 ["hero","hero.story_wings","Hero story — wings, steak & wors","Wings, beef slim steak & wors. / Make it a proper TEM plate."],
 ["hero","hero.menu_heading","Hero menu heading","THE TEM KITCHEN & GRILL"],
 ["hero","hero.menu_note","Hero menu note","Real menu items and prices are confirmed by TEM."],
 ["hero","hero.background_video","Hero grill video",""],
 ["hero","hero.background_image","Hero opening background image",""],
 ["hero","hero.image_pork","Hero foreground — pork & beef image",""],
 ["hero","hero.image_chicken","Hero foreground — chicken image",""],
 ["hero","hero.image_wings","Hero third plate — wings image (shown first)",""],
 ["hero","hero.image_steak","Hero third plate — beef slim steak image (shown second)",""],
 ["hero","hero.image_wors","Hero third plate — wors image (shown third)",""],
 ["grill","grill.heading","Grill section heading","The fire is on. Find your plate."],
 ["grill","grill.description","Grill section description","From pork and beef to flame-grilled chicken, wings, pap and golden fries. Explore the kitchen menu and build your order."],
 ["grill","grill.background_media","Kitchen & Grill background media",""],
 ["bakery","bakery.transition_heading","Bakery transition heading","From the fire. Into the flour."],
 ["bakery","bakery.transition_description","Bakery transition description","The grill gives way to the warmth of the bakery. A little flour in the air, and something fresh is on its way."],
 ["bakery","bakery.story_label","Bakery story label","03 / THE BAKERY"],
 ["bakery","bakery.collection_heading","Bakery collection heading","Good things, freshly made."],
 ["bakery","bakery.collection_description","Bakery collection description","From golden vetkoek and soft muffins to everyday loaves, explore the TEM bakery favourites. Choose a treat and add available items to your basket."],
 ["bakery","bakery.collection_background_media","Bakery collection background media",""],
 ["pub","pub.intro_heading","Pub introduction heading","Make room for good times."],
 ["pub","pub.intro_description","Pub introduction description","Bring your people. Find your corner. Stay for another story."],
 ["pub","pub.pool_title","Billiards feature title","Your people. Your kind of place."],
 ["pub","pub.pool_description","Billiards feature description","Good company and a little friendly competition."],
 ["pub","pub.pool_image","Billiards feature image",""],
 ["pub","pub.drinks_title","Drinks feature title","Here's to being here."],
 ["pub","pub.drinks_description","Drinks feature description","Drinks served in a warmly lit social setting."],
 ["pub","pub.drinks_image","Drinks feature image",""],
 ["pub","pub.events_image","Events feature image",""],
 ["gallery","gallery.heading","Gallery heading","The TEM experience."],
 ["gallery","gallery.description","Gallery description","Moments, food and good company."],
 ["pub","pub.events_title","Events feature title","Got an occasion in mind?"],
 ["pub","pub.events_description","Events feature description","Make it a TEM occasion. Tell us what you're planning and our team can help you explore the possibilities."],
 ["location","location.heading","Location heading","We will leave a light on."],
 ["location","location.description","Location description","Good food, familiar faces and a place to unwind. Find your way to TEM."],
 ["location","location.background_media","Find TEM background media",""],
 ["footer","footer.tagline","Footer tagline","Good food. Good company. Good times."],
 ["social","social.whatsapp","Official WhatsApp link or number",""],
 ["social","social.facebook","Official Facebook page URL",""],
 ["social","social.tiktok","Official TikTok profile URL",""]
] as const;

const money=(v:number)=>new Intl.NumberFormat("en-ZA",{style:"currency",currency:"ZAR",maximumFractionDigits:2}).format(v);
const slugify=(s:string)=>s.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");

// Supabase returns the TOTP QR as raw SVG markup. Normalise the response before
// assigning it to an <img>; avoid wrapping an existing data URL a second time.
const authenticatorQrSrc=(value:string)=>{
 const raw=String(value||"").trim();
 if(!raw)return "";
 if(/^data:image\//i.test(raw))return raw;
 if(/^https?:\/\//i.test(raw))return raw;
 const svg=raw.startsWith("&lt;svg")?raw.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"'):raw;
 if(!/^<svg[\\s>]/i.test(svg)&&!/^<\\?xml[\\s\\S]*?<svg[\\s>]/i.test(svg))return "";
 const markup=svg.replace(/^<\\?xml[^>]*>\\s*/i,"");
 return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(markup);
};

export default function ManagementPortal(){
 const path=window.location.pathname;
 const query=new URLSearchParams(window.location.search);
 const hashParams=new URLSearchParams(window.location.hash.replace(/^#/,""));
 const authType=query.get("type")||hashParams.get("type")||"";
 const authTypes=["invite","recovery","signup","email"];
 const hasAuthPayload=[query,hashParams].some(params=>["code","token_hash","access_token","refresh_token","error","error_code"].some(key=>params.has(key)));
 const setupMarker=readAuthSetup();
 const portal:"admin"|"staff"=path.startsWith("/staff")||query.get("portal")==="staff"||hashParams.get("portal")==="staff"||(!query.get("portal")&&setupMarker?.portal==="staff")?"staff":"admin";
 const passwordAction=authTypes.includes(authType);
 const isPasswordSetupPath=path.startsWith("/set-password")||path==="/auth/callback"||hasAuthPayload||passwordAction||Boolean(setupMarker);
 const authRedirectOrigin=window.location.hostname.endsWith(".tem-pub-and-grill-preview.pages.dev")?"https://feature-bakery-cinematic-dep.tem-pub-and-grill-preview.pages.dev":window.location.origin;
 const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [message,setMessage]=useState("Sign in with your TEM account.");
 const [passwordSetupMode,setPasswordSetupMode]=useState(isPasswordSetupPath);const [newPassword,setNewPassword]=useState("");const [confirmNewPassword,setConfirmNewPassword]=useState("");const [forgotPasswordMode,setForgotPasswordMode]=useState(false);const [bootstrapAvailable,setBootstrapAvailable]=useState(false);const [bootstrapConfigured,setBootstrapConfigured]=useState(false);const [bootstrapMode,setBootstrapMode]=useState(false);const [bootstrapEmail,setBootstrapEmail]=useState("");const [bootstrapName,setBootstrapName]=useState("");const [bootstrapToken,setBootstrapToken]=useState("");
 const [loading,setLoading]=useState(false);const [user,setUser]=useState<any>(null);const [role,setRole]=useState<Role|null>(null);const [displayName,setDisplayName]=useState("");
 const [mfaStage,setMfaStage]=useState<"none"|"enrol"|"verify">("none");const [factorId,setFactorId]=useState("");const [qr,setQr]=useState("");const [secret,setSecret]=useState("");const [code,setCode]=useState("");
 const [tab,setTab]=useState(portal==="staff"?"orders":"overview");const [busy,setBusy]=useState(false);const [notice,setNotice]=useState("");
 const [orders,setOrders]=useState<Order[]>([]);const [notificationLogs,setNotificationLogs]=useState<any[]>([]);const [products,setProducts]=useState<Product[]>([]);const [categories,setCategories]=useState<Category[]>([]);
 const [settings,setSettings]=useState<any>(null);const [contentRows,setContentRows]=useState<ContentRow[]>([]);
 const [events,setEvents]=useState<any[]>([]);const [promotions,setPromotions]=useState<any[]>([]);const [gallery,setGallery]=useState<any[]>([]);const [staff,setStaff]=useState<any[]>([]);const [sections,setSections]=useState<any[]>([]);
 const [productDraft,setProductDraft]=useState<any>(null);const [categoryDraft,setCategoryDraft]=useState<any>(null);const [contentDraft,setContentDraft]=useState<ContentRow|null>(null);const [galleryDraft,setGalleryDraft]=useState<any>(null);const [staffEmail,setStaffEmail]=useState("");const [staffName,setStaffName]=useState("");const [staffRole,setStaffRole]=useState<"staff"|"manager">("staff");const [eventDraft,setEventDraft]=useState<any>(null);const [promotionDraft,setPromotionDraft]=useState<any>(null);
 const [settingsDraft,setSettingsDraft]=useState<any>(null);const [openingHoursText,setOpeningHoursText]=useState("{}");const [uploading,setUploading]=useState(false);
 const workspaceKey=user?.id?("tem-workspace:"+portal+":"+user.id):"";
 const [workspaceReady,setWorkspaceReady]=useState(false);

 const verifyUser=useCallback(async(current:any)=>{
  if(!supabase||!current?.id)return;
  setLoading(true);
  setMessage("Checking your TEM account and authenticator status…");
  try{
   const {data:member,error:memberError}=await supabase.from("staff_members").select("role,is_active,display_name").eq("user_id",current.id).maybeSingle();
   if(memberError)throw new Error("TEM access could not be checked: "+memberError.message);
   if(!member?.is_active){
    await supabase.auth.signOut({scope:"local"});setUser(null);setRole(null);setFactorId("");setQr("");setSecret("");setMfaStage("none");
    setMessage("This account does not have active TEM access. Ask the owner for an invitation.");return;
   }
   if(portal==="admin"&&!["owner","manager"].includes(member.role)){
    if(member.role==="staff"){setMessage("Opening the TEM Staff Portal…");await moveSessionToStaffPortal();window.location.replace("/staff");return;}
    await supabase.auth.signOut({scope:"local"});setUser(null);setRole(null);setFactorId("");setQr("");setSecret("");setMfaStage("none");
    setMessage("This account is not authorised for the Owner Admin Portal. Use the Staff Portal.");return;
   }
   setUser(current);setRole(member.role);setDisplayName(member.display_name||current.email||"TEM team member");
   const {data:assurance,error:assuranceError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
   if(assuranceError)throw new Error("Authenticator assurance could not be checked: "+assuranceError.message);
   if(assurance?.currentLevel==="aal2"){
    setFactorId("");setQr("");setSecret("");setMfaStage("none");setMessage("");return;
   }
   const {data:factors,error:factorError}=await supabase.auth.mfa.listFactors();
   if(factorError)throw new Error("Your registered authenticators could not be loaded: "+factorError.message);
   const totp=factors?.totp||[];
   const verified=totp.find((factor:any)=>factor.status==="verified");
   if(verified){
    setFactorId(verified.id);setQr("");setSecret("");setCode("");setMfaStage("verify");
    setMessage("Your TEM authenticator is already registered. Enter the current six-digit time-based code from the existing TEM entry. Do not generate another key.");return;
   }
   const pending=totp.find((factor:any)=>factor.status!=="verified");
   if(pending){
    setFactorId(pending.id);setMfaStage("enrol");
    try{
     const raw=window.sessionStorage.getItem("tem-mfa-setup:"+current.id);
     const saved=raw?JSON.parse(raw):null;
     if(saved?.factorId===pending.id&&saved?.qr&&saved?.secret){
      setQr(saved.qr);setSecret(saved.secret);setMessage("Your original pending setup has been restored. Keep the same TEM entry in your authenticator app and enter its current six-digit code.");
     }else{
      setQr("");setSecret("");setMessage("TEM found an unfinished authenticator setup, but its original setup key is unavailable in this browser session. Select Generate authenticator key to replace it safely.");
     }
    }catch{
     setQr("");setSecret("");setMessage("TEM found an unfinished authenticator setup, but its setup details could not be read. Select Generate authenticator key to replace it safely.");
    }
    return;
   }
   setFactorId("");setQr("");setSecret("");setCode("");setMfaStage("enrol");
   setMessage("No authenticator is registered yet. Generate a setup key, add TEM to your authenticator app, then enter its current six-digit code.");
  }catch(error:any){
   setFactorId("");setQr("");setSecret("");setMfaStage("enrol");
   setMessage("TEM could not finish checking authenticator status: "+(error?.message||"Unexpected error")+". Use the retry button to check again; no new authenticator has been created.");
  }finally{setLoading(false);}
 },[portal]);

 useEffect(()=>{if(!supabase||portal!=="admin"||user)return;let active=true;void supabase.functions.invoke("tem-owner-bootstrap",{body:{action:"status"}}).then(({data,error})=>{if(active&&!error&&data){setBootstrapAvailable(Boolean(data.available));setBootstrapConfigured(Boolean(data.token_configured));}});return()=>{active=false;};},[portal,user]);
 async function bootstrapOwner(e:FormEvent){e.preventDefault();if(!supabase)return;setLoading(true);setMessage("Creating the first owner invitation…");const {data,error}=await supabase.functions.invoke("tem-owner-bootstrap",{body:{action:"claim",email:bootstrapEmail.trim(),display_name:bootstrapName.trim(),token:bootstrapToken}});setLoading(false);if(error||data?.error){setMessage(data?.error||error?.message||"Owner setup failed.");return;}setMessage(data.message||"First owner registered.");setBootstrapMode(false);setBootstrapAvailable(false);setBootstrapToken("");}
 useEffect(()=>{if(!supabase)return;let mounted=true;const client=supabase;
  const finishPasswordCallback=async()=>{
   const tokenHash=query.get("token_hash")||hashParams.get("token_hash");
   if(tokenHash&&["invite","recovery","signup","email"].includes(authType)){
    setPasswordSetupMode(true);setMessage("Verifying your secure TEM invitation or password link…");
    const {data,error}=await client.auth.verifyOtp({token_hash:tokenHash,type:authType as "invite"|"recovery"|"signup"|"email"});
    if(!mounted)return;
    if(error||!data.user){setMessage("This TEM link is invalid, expired or already used. Request a fresh invitation or password link, then open the newest email.");return;}
    setUser(data.user);setPasswordSetupMode(true);
    window.history.replaceState({}, "",portal==="staff"?"/set-password?portal=staff":"/set-password?portal=admin");
    return;
   }
   const {data,error}=await client.auth.getSession();
   if(!mounted)return;
   if(data.session){
    if(isPasswordSetupPath){setUser(data.session.user);setPasswordSetupMode(true);setMessage("Your link is verified. Create and confirm your TEM password to continue.");}
    else void verifyUser(data.session.user);
   }else if(isPasswordSetupPath){
    setPasswordSetupMode(true);
    setMessage(error?.message||"The secure link could not be verified. It may have expired or already been used. Request a new link and open the latest email.");
   }
  };
  void finishPasswordCallback();
  const {data:listener}=supabase.auth.onAuthStateChange((event,session)=>{
   if(!mounted)return;
   if(session&&isPasswordSetupPath&&["SIGNED_IN","INITIAL_SESSION","PASSWORD_RECOVERY"].includes(event)){
    setUser(session.user);setPasswordSetupMode(true);
    if(event!=="INITIAL_SESSION")setMessage("Your link is verified. Create and confirm your TEM password to continue.");
   }else if(session&&isPasswordSetupPath&&event==="USER_UPDATED"){
    setUser(session.user);
   }else if(session&&!isPasswordSetupPath){
    void verifyUser(session.user);
   }else if(!session){
    setUser(null);setRole(null);setMfaStage("none");
   }
  });
  return()=>{mounted=false;listener.subscription.unsubscribe();};
 },[verifyUser]);

 // Orders with lifecycle fields when the database has them; the base columns otherwise.
 const loadOrders=useCallback(async()=>{
  if(!supabase)return {data:[],error:null} as any;
  const full=await supabase.from("orders").select("*,order_items(name,quantity,unit_price,line_total,options,item_note)").order("created_at",{ascending:false}).limit(150);
  if(!full.error)return full;
  return supabase.from("orders").select("*,order_items(name,quantity,unit_price,line_total)").order("created_at",{ascending:false}).limit(150);
 },[]);
 const refresh=useCallback(async()=>{
  if(!supabase)return;setBusy(true);
  const [o,p,c,s,sc,e,pr,g,st,ss,nl]=await Promise.all([
   loadOrders(),
   supabase.from("products").select("*").order("sort_order"),
   supabase.from("categories").select("id,slug,name,description,sort_order,is_published").order("sort_order"),
   supabase.from("business_settings").select("*").eq("id",1).maybeSingle(),
   supabase.from("site_content").select("*").order("section").order("content_key"),
   supabase.from("events").select("*").order("created_at",{ascending:false}),
   supabase.from("promotions").select("*").order("created_at",{ascending:false}),
   supabase.from("gallery_items").select("*").order("sort_order"),
   role==="owner"?supabase.from("staff_members").select("user_id,role,display_name,is_active,created_at").order("created_at",{ascending:false}):Promise.resolve({data:[],error:null} as any),
   supabase.from("site_sections").select("section_key,label,is_enabled,sort_order,updated_at").order("sort_order"),
   role==="staff"?Promise.resolve({data:[],error:null} as any):supabase.from("order_notification_log").select("id,order_id,status,channel,recipient,delivery_status,provider_reference,error_message,created_at").order("created_at",{ascending:false}).limit(200)
  ]);
  if(o.error)setNotice("Orders: "+o.error.message);else setOrders((o.data||[]) as Order[]);
  if(p.error)setNotice("Products: "+p.error.message);else setProducts((p.data||[]) as Product[]);
  if(!nl.error)setNotificationLogs(nl.data||[]);if(!c.error)setCategories(c.data||[]);if(!s.error){setSettings(s.data);setSettingsDraft((current:any)=>current??s.data);setOpeningHoursText(current=>current==="{}"?JSON.stringify(s.data?.opening_hours||{},null,2):current);}
  if(!sc.error)setContentRows(sc.data||[]);if(!e.error)setEvents(e.data||[]);if(!pr.error)setPromotions(pr.data||[]);if(!g.error)setGallery(g.data||[]);if(!st.error)setStaff(st.data||[]);if(!ss.error)setSections(ss.data||[]);
  setBusy(false);
 },[role]);

 useEffect(()=>{if(user&&mfaStage==="none")void refresh();},[user,mfaStage,refresh]);
 useEffect(()=>{const client=supabase;if(!client||!user||mfaStage!=="none")return;
  const channel=client.channel("tem-live-orders-"+portal).on("postgres_changes",{event:"*",schema:"public",table:"orders"},()=>void refresh()).subscribe();
  return()=>{void client.removeChannel(channel);};
 },[user,portal,mfaStage,refresh]);

 async function signIn(e:FormEvent){e.preventDefault();if(!supabase)return;setLoading(true);setMessage("Checking your TEM access…");const {data,error}=await supabase.auth.signInWithPassword({email,password});if(error||!data.user)setMessage("Sign-in failed. Check your details or ask the owner to verify your account.");else await verifyUser(data.user);setLoading(false);}
 async function submitNewPassword(e:FormEvent){e.preventDefault();if(!supabase||!user)return;if(newPassword.length<10){setMessage("Use at least 10 characters for your password.");return;}if(newPassword!==confirmNewPassword){setMessage("The passwords do not match.");return;}setLoading(true);const {data,error}=await supabase.auth.updateUser({password:newPassword});setLoading(false);if(error){setMessage(error.message);return;}clearAuthSetup();setPassword("");setNewPassword("");setConfirmNewPassword("");setPasswordSetupMode(false);window.history.replaceState({}, "",portal==="staff"?"/staff":"/admin");setMessage("Password saved. Complete your secure TEM sign-in.");await verifyUser(data.user||user);}
 async function requestPasswordReset(e:FormEvent){e.preventDefault();if(!supabase||!email.trim()){setMessage("Enter your account email address first.");return;}setLoading(true);const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:authRedirectOrigin+"/set-password?portal="+portal});setLoading(false);if(error){setMessage(error.status===429?"TEM has reached the current email sending limit. Wait for the limit to reset, or ask the project administrator to configure a dedicated SMTP email provider. No password link was sent.":error.message||"The password email could not be sent. Please try again later.");return;}setMessage("If an account exists for that address, a secure password link has been sent. Open it on this device to choose your password.");setForgotPasswordMode(false);}
 async function sendStaffPasswordReset(userId:string){if(!supabase)return;setBusy(true);const {data,error}=await supabase.functions.invoke("tem-staff-admin",{body:{action:"send_password_reset",user_id:userId}});setBusy(false);if(error||data?.error){setNotice(data?.error||error?.message||"Could not send password setup email.");return;}setNotice("A secure password setup/reset email has been sent to the staff member.");}
 async function startMfa(){
  if(!supabase||!user||loading)return;
  setLoading(true);setMessage("Checking your existing authenticator setup…");
  try{
   const {data:factors,error:listError}=await supabase.auth.mfa.listFactors();
   if(listError)throw new Error("Could not check registered authenticators: "+listError.message);
   const totp=factors?.totp||[];
   const verified=totp.find((factor:any)=>factor.status==="verified");
   if(verified){
    setFactorId(verified.id);setQr("");setSecret("");setCode("");setMfaStage("verify");
    setMessage("A verified TEM authenticator already exists. Enter the current six-digit code from that existing entry.");return;
   }
   const pending=totp.find((factor:any)=>factor.status!=="verified");
   if(pending){
    try{
     const raw=window.sessionStorage.getItem("tem-mfa-setup:"+user.id);
     const saved=raw?JSON.parse(raw):null;
     if(saved?.factorId===pending.id&&saved?.qr&&saved?.secret){
      setFactorId(pending.id);setQr(saved.qr);setSecret(saved.secret);setCode("");setMfaStage("enrol");
      setMessage("Restored your original pending setup. Do not add another TEM entry; enter the current six-digit code from the entry you already scanned.");return;
     }
    }catch{/* Missing or unreadable ephemeral setup material is handled as an interrupted setup. */}
    setMessage("The unfinished setup key is unavailable. Removing that unverified factor before creating a replacement…");
    const {error:removeError}=await supabase.auth.mfa.unenroll({factorId:pending.id});
    if(removeError)throw new Error("The unfinished authenticator could not be reset: "+removeError.message);
    try{window.sessionStorage.removeItem("tem-mfa-setup:"+user.id);}catch{/* Ignore unavailable session storage. */}
   }
   const {data,error}=await supabase.auth.mfa.enroll({factorType:"totp",friendlyName:"TEM secure sign-in"});
   if(error||!data)throw new Error(error?.message||"Supabase did not return an authenticator setup.");
   const setup={factorId:data.id,qr:data.totp.qr_code,secret:data.totp.secret};
   try{window.sessionStorage.setItem("tem-mfa-setup:"+user.id,JSON.stringify(setup));}catch{/* The QR and manual key remain available in this screen. */}
   setFactorId(data.id);setQr(data.totp.qr_code);setSecret(data.totp.secret);setCode("");setMfaStage("enrol");
   setMessage(pending?"The previous unfinished factor was replaced. Remove the older TEM entry from your authenticator app, then scan this new QR code or enter the new manual key.":"Your TEM authenticator key is ready. Add it once to your authenticator app, then enter the current six-digit time-based code.");
  }catch(error:any){
   setMessage("Authenticator setup failed: "+(error?.message||"Unexpected error")+". Nothing has been unlocked. You can retry the setup button.");
  }finally{setLoading(false);}
 }
 async function verifyMfa(e:FormEvent){
  e.preventDefault();
  if(!supabase||!factorId||loading)return;
  const submittedCode=code.trim();
  if(!/^\d{6}$/.test(submittedCode)){setMessage("Enter all six digits from your authenticator app.");return;}
  setLoading(true);setMessage("Verifying your current authenticator code…");
  try{
   // Several devices can be registered; each has its own secret. Try the expected
   // device first, then the person's other verified devices.
   const {data:factorList}=await supabase.auth.mfa.listFactors();
   const candidates=[factorId,...((factorList?.totp||[]) as any[]).filter(f=>f.status==="verified"&&f.id!==factorId).map(f=>f.id)];
   let lastError:any=null;let matched=false;
   for(const candidate of candidates){const {error}=await supabase.auth.mfa.challengeAndVerify({factorId:candidate,code:submittedCode});if(!error){matched=true;break;}lastError=error;if(mfaStage==="enrol")break;}
   if(!matched)throw new Error(lastError?.message||"The code did not match");
   const {data:assurance,error:assuranceError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
   if(assuranceError)throw new Error("The code was checked, but TEM could not confirm the secure session: "+assuranceError.message);
   if(assurance?.currentLevel!=="aal2")throw new Error("The code was not confirmed at the required security level. Wait for the next time-based code and try again.");
   setMfaStage("none");setCode("");setQr("");setSecret("");setFactorId("");
   try{window.sessionStorage.removeItem("tem-mfa-setup:"+user?.id);}catch{/* Ignore unavailable session storage. */}
   setMessage("");setNotice("Authenticator verified. Your TEM portal is now unlocked.");
  }catch(error:any){
   setMessage("Authenticator verification failed: "+(error?.message||"Unexpected error")+". Check that your phone's date and time are set automatically, then use the newest six-digit code and try again.");
  }finally{setLoading(false);}
 }
 async function signOut(){await supabase?.auth.signOut({scope:"local"});setUser(null);setRole(null);setMfaStage("none");window.location.href="/";}
 async function upload(file:File){if(!supabase)return "";if(!["image/jpeg","image/png","image/webp","image/avif","image/gif","video/mp4","video/webm"].includes(file.type)){setNotice("Unsupported file type.");return "";}if(file.size>20*1024*1024){setNotice("Files must be 20 MB or smaller.");return "";}setUploading(true);let uploadFile=file;
  if(file.type.startsWith("image/")&&file.type!=="image/gif"){
   try{
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const context=canvas.getContext("2d");if(!context)throw new Error("Image processing is unavailable.");
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("Image optimisation failed.")),"image/webp",.82));
    if(blob.size<file.size)uploadFile=new File([blob],file.name.replace(/\.[^.]+$/i,"")+".webp",{type:"image/webp"});
   }catch(error){console.warn("TEM image optimisation skipped; original file will be uploaded.",error);}
  }
  const safe=uploadFile.name.replace(/[^a-zA-Z0-9._-]/g,"-");const path=Date.now()+"-"+crypto.randomUUID()+"-"+safe;const {error}=await supabase.storage.from("tem-site-media").upload(path,uploadFile,{contentType:uploadFile.type,cacheControl:"31536000",upsert:false});setUploading(false);if(error){setNotice("Upload failed: "+error.message);return "";}const {data}=supabase.storage.from("tem-site-media").getPublicUrl(path);return data.publicUrl;}
 async function saveCategory(e:FormEvent){e.preventDefault();if(!supabase||!categoryDraft)return;const payload={slug:slugify(categoryDraft.slug||categoryDraft.name),name:categoryDraft.name.trim(),description:categoryDraft.description||null,sort_order:Number(categoryDraft.sort_order||0),is_published:Boolean(categoryDraft.is_published)};const result=categoryDraft.id?await supabase.from("categories").update(payload).eq("id",categoryDraft.id):await supabase.from("categories").insert(payload);if(result.error)setNotice(result.error.message);else{setCategoryDraft(null);setNotice("Menu category saved.");await refresh();}}
 async function deleteCategory(id:string){if(!supabase||!window.confirm("Delete this category? Products will become uncategorised."))return;const {error}=await supabase.from("categories").delete().eq("id",id);if(error)setNotice(error.message);else{setNotice("Category deleted.");await refresh();}}
 async function saveProduct(e:FormEvent){e.preventDefault();if(!supabase||!productDraft)return;setBusy(true);const payload={category_id:productDraft.category_id||null,slug:slugify(productDraft.slug||productDraft.name),name:productDraft.name.trim(),description:productDraft.description.trim(),price:Number(productDraft.price),portion_label:productDraft.portion_label||null,menu_group:productDraft.menu_group||null,image_url:productDraft.image_url||null,is_available:Boolean(productDraft.is_available),is_published:Boolean(productDraft.is_published),is_demo:false,sort_order:Number(productDraft.sort_order||0),...(productDraft.options!==undefined?{options:cleanOptions(parseOptionGroups(productDraft.options))}:{})};let result:any=productDraft.id?await supabase.from("products").update(payload).eq("id",productDraft.id):await supabase.from("products").insert(payload);if(result.error&&/options/i.test(result.error.message)&&"options" in payload){const {options:_ignored,...basic}=payload as any;result=productDraft.id?await supabase.from("products").update(basic).eq("id",productDraft.id):await supabase.from("products").insert(basic);if(!result.error)setNotice("Product saved. Customer preferences need the latest TEM database update before they can be saved.");}setBusy(false);if(result.error){setNotice(result.error.message);return;}setProductDraft(null);setNotice(current=>current.startsWith("Product saved. Customer")?current:"Product saved.");await refresh();}
 async function deleteProduct(id:string){if(!supabase||!window.confirm("Delete this product? Existing order snapshots will remain."))return;const {error}=await supabase.from("products").delete().eq("id",id);if(error)setNotice(error.message);else{setNotice("Product deleted.");await refresh();}}
 async function saveContent(e:FormEvent){e.preventDefault();if(!supabase||!contentDraft)return;const {error}=await supabase.from("site_content").upsert({...contentDraft,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:"content_key"});if(error)setNotice(error.message);else{setContentDraft(null);setNotice("Website content saved.");await refresh();}}
 async function saveSettings(e:FormEvent){e.preventDefault();if(!supabase||!settingsDraft)return;let parsedHours:any;try{parsedHours=JSON.parse(openingHoursText);}catch{setNotice("Opening hours must be valid JSON before saving.");return;}const payload={business_name:settingsDraft.business_name,tagline:settingsDraft.tagline,phone:settingsDraft.phone,whatsapp_number:settingsDraft.whatsapp_number,email:settingsDraft.email,address:settingsDraft.address,opening_hours:parsedHours,currency:"ZAR",orders_enabled:settingsDraft.orders_enabled,collection_enabled:settingsDraft.collection_enabled,delivery_enabled:settingsDraft.delivery_enabled};const {error}=await supabase.from("business_settings").update(payload).eq("id",1);if(error)setNotice(error.message);else{setNotice("Business settings saved.");await refresh();}}
 async function inviteStaff(e:FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);const {data,error}=await supabase.functions.invoke("tem-staff-admin",{body:{action:"invite",email:staffEmail.trim(),display_name:staffName.trim(),role:staffRole}});setBusy(false);if(error||data?.error){setNotice(data?.error||error?.message||"Invitation failed.");return;}setStaffEmail("");setStaffName("");setNotice("Invitation requested. The team member must accept the email invitation and complete authenticator setup.");await refresh();}
 async function updateOrder(order:Order,status:string){if(!supabase)return;setBusy(true);const {data,error}=await supabase.functions.invoke("tem-order-status",{body:{order_id:order.id,status}});setBusy(false);if(error||data?.error){setNotice(data?.error||error?.message||"Could not update order.");return;}setNotice(data.notification?.sent?"Order updated and customer email sent.":data.notification?.reason==="no_email"?"Order updated. Customer has no email on this order; use the WhatsApp update link.":data.notification?.reason==="email_delivery_failed"?"Order updated, but the customer email could not be delivered. Use the WhatsApp update link and check the notification log.":data.notification?.reason==="email_provider_not_configured"?"Order updated. Automatic email is not configured yet; use the WhatsApp update link.":"Order updated.");await refresh();}
 async function setStaffActive(id:string,active:boolean){if(!supabase)return;const {error}=await supabase.from("staff_members").update({is_active:active}).eq("user_id",id);if(error)setNotice(error.message);else{setNotice("Staff access updated.");await refresh();}}
 async function deleteRecord(table:string,id:string){if(!supabase||!window.confirm("Delete this record?"))return;const {error}=await supabase.from(table).delete().eq("id",id);if(error)setNotice(error.message);else{setNotice("Record deleted.");await refresh();}}
 // Persist unfinished owner/staff workspace edits per account and portal on this browser. Authentication tokens and MFA secrets are never included.
 useEffect(()=>{
  if(!user?.id||!workspaceKey){setWorkspaceReady(false);return;}
  try{const raw=window.localStorage.getItem(workspaceKey);const saved=raw?JSON.parse(raw):null;
   if(saved){if(typeof saved.tab==="string")setTab(saved.tab);if(saved.productDraft!==undefined)setProductDraft(saved.productDraft);if(saved.categoryDraft!==undefined)setCategoryDraft(saved.categoryDraft);if(saved.contentDraft!==undefined)setContentDraft(saved.contentDraft);if(saved.galleryDraft!==undefined)setGalleryDraft(saved.galleryDraft);if(saved.eventDraft!==undefined)setEventDraft(saved.eventDraft);if(saved.promotionDraft!==undefined)setPromotionDraft(saved.promotionDraft);if(saved.settingsDraft!==undefined)setSettingsDraft(saved.settingsDraft);if(typeof saved.openingHoursText==="string")setOpeningHoursText(saved.openingHoursText);if(typeof saved.staffEmail==="string")setStaffEmail(saved.staffEmail);if(typeof saved.staffName==="string")setStaffName(saved.staffName);if(saved.staffRole==="staff"||saved.staffRole==="manager")setStaffRole(saved.staffRole);}
  }catch{setNotice("Saved workspace progress could not be restored. Your server data remains unchanged.");}
  setWorkspaceReady(true);
 },[user?.id,workspaceKey]);
 useEffect(()=>{
  if(!workspaceReady||!workspaceKey)return;
  try{window.localStorage.setItem(workspaceKey,JSON.stringify({tab,productDraft,categoryDraft,contentDraft,galleryDraft,eventDraft,promotionDraft,settingsDraft,openingHoursText,staffEmail,staffName,staffRole,savedAt:new Date().toISOString()}));}
  catch{setNotice("This browser could not save your workspace progress. Keep this tab open until your changes are saved.");}
 },[workspaceReady,workspaceKey,tab,productDraft,categoryDraft,contentDraft,galleryDraft,eventDraft,promotionDraft,settingsDraft,openingHoursText,staffEmail,staffName,staffRole]);
 const isAdmin=portal==="admin";
 async function setSectionEnabled(section:any,enabled:boolean){if(!supabase||role!=="owner")return;const {error}=await supabase.from("site_sections").update({is_enabled:enabled,updated_by:user.id,updated_at:new Date().toISOString()}).eq("section_key",section.section_key);if(error)setNotice(error.message);else{setNotice("Website section visibility updated.");await refresh();}}
 const nav:Array<[string,string,any]>=isAdmin?[["overview","Overview",LayoutDashboard],["orders","Live orders",ClipboardList],["collect","Collection desk",PackageCheck],["availability","Sold-out switches",ToggleRight],["products","Menu & prices",UtensilsCrossed],["website","Website content",Globe],["media","Media library",Images],["events","Events & promos",Megaphone],...(role==="owner"?[["settings","Business settings",Settings],["team","Team & access",Users]] as Array<[string,string,any]>:[]),["security","My security",KeyRound]]:[["orders","Live orders",ClipboardList],["collect","Collection desk",PackageCheck],["availability","Sold-out switches",ToggleRight],["security","My security",KeyRound]];
 const [collectTarget,setCollectTarget]=useState<Order|null>(null);
 const notify=useCallback((m:string)=>setNotice(m),[]);
 const activeOrders=orders.filter(o=>!["completed","cancelled"].includes(o.status));
 const statusLabel=(s:string)=>({submitted:"New order",received:"Received",confirmed:"Confirmed",preparing:"Preparing",ready:"Ready for collection",completed:"Completed",cancelled:"Cancelled"} as Record<string,string>)[s]||s;
 const allContent=useMemo(()=>contentFields.map(([section,key,label,initial])=>{const found=contentRows.find(x=>x.content_key===key);return found||{content_key:key,section,label,content:initial,media_url:null,media_alt:null,is_published:true};}),[contentRows]);
 const recentChanges=useMemo(()=>[
  ...products.filter(x=>x.updated_at).map(x=>({label:x.name,area:"Product",updated_at:x.updated_at,detail:money(Number(x.price))})),
  ...contentRows.filter(x=>x.updated_at).map(x=>({label:x.label,area:"Website content",updated_at:x.updated_at,detail:x.media_url?"Text / media updated":"Wording updated"})),
  ...events.filter(x=>x.updated_at).map(x=>({label:x.title,area:"Event",updated_at:x.updated_at,detail:x.is_published?"Published":"Draft"})),
  ...promotions.filter(x=>x.updated_at).map(x=>({label:x.title,area:"Promotion",updated_at:x.updated_at,detail:x.is_published?"Published":"Draft"})),
  ...sections.filter(x=>x.updated_at).map(x=>({label:x.label,area:"Section visibility",updated_at:x.updated_at,detail:x.is_enabled?"Visible":"Hidden"}))
 ].sort((a,b)=>new Date(b.updated_at).getTime()-new Date(a.updated_at).getTime()).slice(0,8),[products,contentRows,events,promotions,sections]);
 const mediaCoverage=useMemo(()=>({assigned:allContent.filter(x=>Boolean(x.media_url)).length,total:allContent.length,missing:allContent.filter(x=>!x.media_url).length}),[allContent]);

 if(!supabase)return <main className="tem-admin-shell"><section className="tem-login"><p>TEM · PRIVATE ACCESS</p><h1>Management connection unavailable</h1><p>Supabase client configuration is missing. No management actions are available.</p><a href="/">Return to TEM</a></section></main>;
 if(passwordSetupMode)return <main className="tem-admin-shell"><header className="tem-admin-top"><a href="/" className="tem-admin-brand">TEM<span>.</span><small>SECURE ACCOUNT SETUP</small></a><a href={portal==="staff"?"/staff":"/admin"} className="tem-back-link"><ArrowLeft size={15}/> Back to sign in</a></header><section className="tem-login"><span className="tem-eyebrow">TEM PUB & GRILL / ACCOUNT SECURITY</span><h1>Choose your password.</h1><p>{user?"Create a private password for your TEM account. You will then complete authenticator verification before accessing the portal.":"Verifying your secure invitation or password link…"}</p>{user?<form onSubmit={submitNewPassword} className="tem-login-form"><label>New password<input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} autoComplete="new-password" minLength={10} required/></label><label>Confirm new password<input type="password" value={confirmNewPassword} onChange={e=>setConfirmNewPassword(e.target.value)} autoComplete="new-password" minLength={10} required/></label><button disabled={loading}>{loading?"Saving password…":"Save password"} <ShieldCheck size={16}/></button><small>{message||"Use at least 10 characters. Keep this password private."}</small></form>:<div className="tem-login-form"><small>{message}</small><a className="tem-bootstrap-link" href={portal==="staff"?"/staff":"/admin"}>Return to sign in</a></div>}</section></main>;
 if(!user)return <main className="tem-admin-shell"><header className="tem-admin-top"><a href="/" className="tem-admin-brand">TEM<span>.</span><small>{isAdmin?"OWNER ADMIN":"STAFF OPERATIONS"}</small></a><a href="/" className="tem-back-link"><ArrowLeft size={15}/> Back to website</a></header><section className="tem-login"><span className="tem-eyebrow">TEM PUB & GRILL / {isAdmin?"OWNER ADMIN PORTAL":"STAFF PORTAL"}</span><h1>{isAdmin?"The business, in your hands.":"The team, in sync."}</h1><p>{isAdmin?"A private workspace for authorised owners and managers.":"Secure access to incoming orders and kitchen operations."}</p>{bootstrapMode&&bootstrapAvailable?<form onSubmit={bootstrapOwner} className="tem-login-form"><h2>Register the first TEM owner</h2><p>One-time setup. The owner invitation is sent to this email. A strong bootstrap secret must already be configured in Supabase Edge Function Secrets.</p><label>Owner full name<input value={bootstrapName} onChange={e=>setBootstrapName(e.target.value)} required minLength={2}/></label><label>Owner email<input type="email" value={bootstrapEmail} onChange={e=>setBootstrapEmail(e.target.value)} required/></label><label>One-time setup token<input type="password" value={bootstrapToken} onChange={e=>setBootstrapToken(e.target.value)} autoComplete="off" required/></label><button disabled={loading||!bootstrapConfigured}>{loading?"Creating invitation…":"Create owner invitation"} <ShieldCheck size={16}/></button><button type="button" className="tem-text-button" onClick={()=>setBootstrapMode(false)}>Back to sign in</button><small>{bootstrapConfigured?message:"The owner bootstrap token has not yet been configured in Supabase Edge Function Secrets."}</small></form>:forgotPasswordMode?<form onSubmit={requestPasswordReset} className="tem-login-form"><label>Account email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required/></label><button disabled={loading}>{loading?"Sending secure link…":"Email me a password link"} <ArrowRight size={16}/></button><small>{message}</small><button type="button" className="tem-text-button" onClick={()=>setForgotPasswordMode(false)}>Back to sign in</button></form>:<form onSubmit={signIn} className="tem-login-form"><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></label><button disabled={loading}>{loading?"Verifying…":"Continue securely"} <ArrowRight size={16}/></button><button type="button" className="tem-text-button" onClick={()=>{setForgotPasswordMode(true);setMessage("Enter the email address linked to your TEM account.");}}>Forgot password? Set or reset it by email</button><small>{message}</small>{bootstrapAvailable&&isAdmin&&<button type="button" className="tem-bootstrap-link" onClick={()=>{setBootstrapMode(true);setMessage("Set up the first owner account.");}}>Set up the first owner</button>}</form>}<div className="tem-login-foot"><ShieldCheck size={15}/> Staff accounts are invited by the owner. Public self-registration is not part of this portal.</div></section></main>;

 if(mfaStage!=="none")return <main className="tem-admin-shell"><header className="tem-admin-top"><a className="tem-admin-brand" href="/">TEM<span>.</span><small>SECURE ACCESS</small></a><button className="tem-text-button" onClick={signOut}>Sign out</button></header><section className="tem-login tem-mfa"><span className="tem-eyebrow">ADDITIONAL SECURITY REQUIRED</span><h1>{mfaStage==="enrol"?"Connect your authenticator.":"Verify your authenticator."}</h1><p>{mfaStage==="enrol"?"Use Google Authenticator, Microsoft Authenticator or another time-based authenticator. Scan the QR code or use the manual setup key, then enter the six-digit code generated by the app.":"Enter the current six-digit code from the authenticator app already linked to your TEM account."}</p>{mfaStage==="enrol"&&(!qr||!secret)&&<button type="button" onClick={()=>void startMfa()} disabled={loading}>{loading?"Preparing…":factorId?"Restore / regenerate authenticator setup key":"Generate authenticator setup key"}</button>}{qr&&<img className="tem-mfa-qr" src={authenticatorQrSrc(qr)} alt="Scan this TEM authenticator QR code" onError={e=>{e.currentTarget.style.display="none";setMessage("The QR image could not be displayed on this device. Use the manual setup key below to add TEM as a time-based authenticator.");}}/>}{secret&&<div className="tem-mfa-secret"><span>Manual setup key</span><b>{secret}</b></div>}{factorId&&<form onSubmit={verifyMfa} className="tem-login-form tem-mfa-code-form"><label>Six-digit authenticator code<input aria-label="Six-digit authenticator code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} required/></label><button type="submit" disabled={loading||code.length!==6}>{loading?"Verifying code…":"Verify code and enter portal"} <ShieldCheck size={16}/></button><small role="status">{message}</small></form>}{!factorId&&message&&<p className="tem-mfa-message" role="status">{message}</p>}</section></main>;

 const titles:Record<string,[string,string]>={overview:["Business overview","Today at a glance, and what changed recently."],orders:["Live orders","Accept, cook and hand over. New orders appear instantly."],collect:["Collection desk","Check the customer's 6-digit code before handing over any order."],availability:["Sold-out switches","Tap an item to mark it sold out or available again. Customers see it immediately."],products:["Menu & prices","Products, prices, photos and customer preferences."],website:["Website content","Wording and media on the live website."],media:["Media library","Images and videos stored for the website."],events:["Events & promotions","What's on at TEM."],settings:["Business settings","Contact details, opening hours and ordering switches."],team:["Team & access","Invite people, reset passwords and manage their authenticators."],security:["My security","Your sign-in authenticator devices."]};
 const [pageTitle,pageIntro]=titles[tab]||["TEM",""];
 const readyCount=orders.filter(o=>o.status==="ready").length;const newCount=orders.filter(o=>o.status==="submitted").length;
 return <main className="tem-admin-shell tp-shell"><header className="tem-admin-top tp-top"><a href="/" className="tem-admin-brand">TEM<span>.</span><small>{isAdmin?"OWNER ADMIN":"STAFF"}</small></a><div className="tp-top-live"><i/> Live</div><div className="tem-user-tools"><span className="tp-user"><b>{(displayName||"T").slice(0,1).toUpperCase()}</b>{displayName}<small>{role}</small></span><button className="tem-text-button" onClick={signOut}><LogOut size={15}/> Sign out</button></div></header>
 <div className="tem-admin-layout tp-layout"><nav className="tem-admin-sidebar tp-nav" aria-label="Portal sections">{nav.map(([key,label,Icon])=><button key={key} className={tab===key?"active":""} onClick={()=>setTab(key)} aria-current={tab===key?"page":undefined}><Icon size={19}/><span>{label}</span>{key==="orders"&&newCount>0&&<b className="tp-badge">{newCount}</b>}{key==="collect"&&readyCount>0&&<b className="tp-badge is-ready">{readyCount}</b>}</button>)}<div className="tem-sidebar-foot"><ShieldCheck size={15}/> Protected workspace</div></nav>
 <section className="tem-admin-main tp-main"><div className="tem-page-head tp-page-head"><div><h1>{pageTitle}</h1><p>{pageIntro}</p></div><button className="tem-refresh" onClick={()=>void refresh()} disabled={busy}><RefreshCw size={15} className={busy?"tp-spin":""}/> Refresh</button></div>
 {notice&&<div className="tem-notice" role="status">{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
 {tab==="overview"&&<><div className="tem-stat-grid tp-overview-stats"><button type="button" onClick={()=>setTab("orders")}><span>Live orders</span><b>{activeOrders.length}</b></button><button type="button" onClick={()=>setTab("collect")}><span>Ready to hand over</span><b>{orders.filter(o=>o.status==="ready").length}</b></button><button type="button" onClick={()=>setTab("orders")}><span>Awaiting payment</span><b>{activeOrders.filter(o=>!["paid","not_required"].includes(o.payment_status)).length}</b></button><article><span>Orders today</span><b>{orders.filter(o=>new Date(o.created_at).toDateString()===new Date().toDateString()&&o.status!=="cancelled").length}</b></article><article><span>Paid today</span><b>{money(orders.filter(o=>new Date(o.created_at).toDateString()===new Date().toDateString()&&o.payment_status==="paid"&&o.status!=="cancelled").reduce((sum,o)=>sum+Number(o.total),0))}</b></article><button type="button" onClick={()=>setTab("availability")}><span>Sold out now</span><b>{products.filter(p=>p.is_published&&!p.is_available).length}</b></button><article><span>Menu items</span><b>{products.length}</b></article><article><span>Website media set</span><b>{mediaCoverage.assigned}/{mediaCoverage.total}</b></article></div>
 <section className="tem-panel tem-change-panel"><div className="tem-panel-head"><div><h2>Recent website changes</h2><p>Latest saved changes from records that expose an update timestamp. Drafts are not automatically published.</p></div><button onClick={()=>setTab("website")}>Manage content <ArrowRight size={14}/></button></div>{recentChanges.length?recentChanges.map((change,i)=><article className="tem-change-row" key={change.area+change.label+i}><div><b>{change.label}</b><small>{change.area} · {change.detail}</small></div><time dateTime={change.updated_at}>{new Date(change.updated_at).toLocaleString("en-ZA")}</time></article>):<p className="tem-muted">No timestamped website changes are available yet.</p>}</section><div className="tem-two-col"><section className="tem-panel"><div className="tem-panel-head"><h2>Latest orders</h2><button onClick={()=>setTab("orders")}>View queue <ArrowRight size={14}/></button></div>{orders.slice(0,5).map(o=><div className="tem-order-mini" key={o.id}><div><b>{o.order_number}</b><small>{o.customer_name} · {new Date(o.created_at).toLocaleString("en-ZA")}</small></div><span>{statusLabel(o.status)}</span></div>)}{!orders.length&&<p className="tem-muted">No real orders recorded yet.</p>}</section><section className="tem-panel"><div className="tem-panel-head"><h2>Readiness checks</h2></div><div className="tem-check-row"><span>Business contact details</span><b>{settings?.phone&&settings?.whatsapp_number?"Configured":"Incomplete"}</b></div><div className="tem-check-row"><span>Product catalogue</span><b>{products.length?"Has records":"Empty"}</b></div><div className="tem-check-row"><span>Online ordering</span><b>{settings?.orders_enabled?"Enabled":"Disabled"}</b></div><div className="tem-check-row"><span>Collection / delivery</span><b>{settings?.collection_enabled||settings?.delivery_enabled?"Configured":"Not enabled"}</b></div><div className="tem-check-row"><span>Media storage</span><b>Available</b></div></section></div></>}
 {tab==="website"&&<div className="tem-panel"><div className="tem-panel-head"><div><h2>Website wording & section content</h2><p>These fields map to the live website. Unedited fields continue using their current copy.</p></div></div><div className="tem-section-controls"><div className="tem-panel-head"><h2>Visible website sections</h2><span>Owner only</span></div>{sections.map(section=><label key={section.section_key} className="tem-section-toggle"><input type="checkbox" checked={section.is_enabled} disabled={role!=="owner"} onChange={e=>void setSectionEnabled(section,e.target.checked)}/><span>{section.label}</span><small>{section.is_enabled?"Visible":"Hidden"}</small></label>)}</div><div className="tem-content-grid">{allContent.map(row=><button className="tem-content-card" key={row.content_key} onClick={()=>setContentDraft({...row})}><span>{row.section.toUpperCase()} / {row.content_key}</span>{row.media_url&&<ContentMediaPreview url={row.media_url} alt={row.media_alt||""}/>}<b>{row.label}</b><small>{row.content}</small><em>{row.media_url?"Media assigned":"No custom media"} · {contentRows.some(x=>x.content_key===row.content_key)?"Saved to website":"Using current website copy"}</em></button>)}</div>{contentDraft&&<form className="tem-editor-form" onSubmit={saveContent}><div className="tem-panel-head"><h2>Edit {contentDraft.label}</h2><button type="button" onClick={()=>setContentDraft(null)}><X size={16}/></button></div><label>Customer-facing wording<textarea rows={4} value={contentDraft.content} onChange={e=>setContentDraft({...contentDraft,content:e.target.value})}/></label><label>Image or video URL<input value={contentDraft.media_url||""} onChange={e=>setContentDraft({...contentDraft,media_url:e.target.value||null})} placeholder="Upload below or paste a verified URL"/></label><label>Media alt text<input value={contentDraft.media_alt||""} onChange={e=>setContentDraft({...contentDraft,media_alt:e.target.value})}/></label>{contentDraft.media_url&&<ContentMediaPreview url={contentDraft.media_url} alt={contentDraft.media_alt||"Media preview"} controls/>}<label className="tem-check"><input type="checkbox" checked={contentDraft.is_published} onChange={e=>setContentDraft({...contentDraft,is_published:e.target.checked})}/> Visible on public website</label><div className="tem-editor-actions"><label className="tem-upload-label"><Upload size={15}/> {uploading?"Uploading…":"Upload media"}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm" onChange={async e=>{const f=e.target.files?.[0];if(f){const url=await upload(f);if(url)setContentDraft(d=>d?{...d,media_url:url}:d);}}}/></label><button type="submit" disabled={busy}><Save size={15}/> Save content</button></div></form>}</div>}
 {tab==="products"&&<div className="tem-panel"><div className="tem-panel-head"><div><h2>Product catalogue</h2><p>Only products saved here can become purchasable. Publishing is separate from availability.</p></div><button onClick={()=>setProductDraft({name:"",slug:"",description:"",price:"",category_id:categories[0]?.id||"",image_url:"",portion_label:"",menu_group:"",is_available:true,is_published:false,sort_order:products.length,options:[]})}><Plus size={15}/> Add product</button></div>{productDraft&&<form className="tem-editor-form" onSubmit={saveProduct}><div className="tem-panel-head"><h2>{productDraft.id?"Edit product":"New product"}</h2><button type="button" onClick={()=>setProductDraft(null)}><X size={16}/></button></div><div className="tem-form-grid"><label>Product name<input required value={productDraft.name} onChange={e=>setProductDraft({...productDraft,name:e.target.value})}/></label><label>URL slug<input required value={productDraft.slug} onChange={e=>setProductDraft({...productDraft,slug:e.target.value})}/></label><label>Category<select value={productDraft.category_id||""} onChange={e=>setProductDraft({...productDraft,category_id:e.target.value})}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Price (ZAR)<input type="number" min="0" step="0.01" required value={productDraft.price} onChange={e=>setProductDraft({...productDraft,price:e.target.value})}/></label><label>Grill menu group<select value={productDraft.menu_group||""} onChange={e=>setProductDraft({...productDraft,menu_group:e.target.value||null})}><option value="">Not a grill item</option><option value="pork">Pork</option><option value="beef">Beef</option><option value="chicken">Chicken</option><option value="wings">Wings</option><option value="sides">Pap & fries / sides</option></select></label><label>Portion / serving label<input value={productDraft.portion_label||""} onChange={e=>setProductDraft({...productDraft,portion_label:e.target.value})} placeholder="Enter a confirmed portion"/></label><label className="wide">Description<textarea rows={3} value={productDraft.description||""} onChange={e=>setProductDraft({...productDraft,description:e.target.value})}/></label><label>Image URL<input value={productDraft.image_url||""} onChange={e=>setProductDraft({...productDraft,image_url:e.target.value})}/></label><label>Sort order<input type="number" value={productDraft.sort_order} onChange={e=>setProductDraft({...productDraft,sort_order:e.target.value})}/></label></div>{productDraft.image_url&&<img className="tem-product-preview" src={productDraft.image_url} alt="Product preview"/>}<OptionsEditor value={parseOptionGroups(productDraft.options)} onChange={next=>setProductDraft((d:any)=>({...d,options:next}))}/><div className="tem-editor-actions"><label className="tem-upload-label"><Upload size={15}/> {uploading?"Uploading…":"Upload product image"}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={async e=>{const f=e.target.files?.[0];if(f){const url=await upload(f);if(url)setProductDraft((d:any)=>({...d,image_url:url}));}}}/></label><label className="tem-check"><input type="checkbox" checked={productDraft.is_available} onChange={e=>setProductDraft({...productDraft,is_available:e.target.checked})}/> Available</label><label className="tem-check"><input type="checkbox" checked={productDraft.is_published} onChange={e=>setProductDraft({...productDraft,is_published:e.target.checked})}/> Published</label><button type="submit" disabled={busy}><Save size={15}/> Save product</button></div></form>}<section className="tem-category-manager"><div className="tem-panel-head"><div><h2>Menu categories</h2><p>Manage the categories available to the public menu.</p></div><button onClick={()=>setCategoryDraft({name:"",slug:"",description:"",sort_order:categories.length,is_published:true})}><Plus size={14}/> Add category</button></div>{categoryDraft&&<form className="tem-editor-form" onSubmit={saveCategory}><div className="tem-form-grid"><label>Category name<input required value={categoryDraft.name} onChange={e=>setCategoryDraft({...categoryDraft,name:e.target.value})}/></label><label>Slug<input value={categoryDraft.slug} onChange={e=>setCategoryDraft({...categoryDraft,slug:e.target.value})}/></label><label className="wide">Description<textarea rows={2} value={categoryDraft.description||""} onChange={e=>setCategoryDraft({...categoryDraft,description:e.target.value})}/></label><label>Sort order<input type="number" value={categoryDraft.sort_order} onChange={e=>setCategoryDraft({...categoryDraft,sort_order:e.target.value})}/></label><label className="tem-check"><input type="checkbox" checked={categoryDraft.is_published} onChange={e=>setCategoryDraft({...categoryDraft,is_published:e.target.checked})}/> Published</label></div><div className="tem-editor-actions"><button type="submit"><Save size={14}/> Save category</button><button type="button" onClick={()=>setCategoryDraft(null)}>Cancel</button></div></form>}<div className="tem-table-list">{categories.map(c=><article key={c.id}><div><b>{c.name}</b><small>{c.slug} · {c.is_published?"Published":"Hidden"} · Order {c.sort_order}</small></div><button onClick={()=>setCategoryDraft({...c})}>Edit</button><button className="danger" onClick={()=>void deleteCategory(c.id)}><Trash2 size={14}/></button></article>)}</div></section><div className="tem-table-list">{products.map(p=><article key={p.id}><img src={p.image_url||""} alt=""/><div><b>{p.name}</b><small>{categories.find(c=>c.id===p.category_id)?.name||"Uncategorised"} · {p.portion_label||"Portion not set"} · {money(Number(p.price))} · {p.is_published?"Published":"Draft"} · {p.is_available?"Available":"Unavailable"}</small></div><button onClick={()=>setProductDraft({...p,price:String(p.price),portion_label:p.portion_label||"",menu_group:p.menu_group||""})}>Edit</button><button className="danger" onClick={()=>void deleteProduct(p.id)}><Trash2 size={14}/></button></article>)}{!products.length&&<p className="tem-muted">No product records exist yet. Add only items, portions, descriptions and prices confirmed by TEM.</p>}</div></div>}
 {tab==="media"&&<div className="tem-panel"><div className="tem-panel-head"><div><h2>Media library</h2><p>Upload image and video assets to TEM-owned Supabase Storage. Public website URLs are generated after upload.</p></div><label className="tem-upload-label"><ImagePlus size={15}/> {uploading?"Uploading…":"Upload media"}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm" onChange={async e=>{const f=e.target.files?.[0];if(f){const url=await upload(f);if(url){const {error}=await supabase!.from("gallery_items").insert({title:f.name.replace(/\.[^.]+$/,""),image_url:url,category:"general",alt_text:f.name,is_published:false,sort_order:gallery.length});if(error)setNotice(error.message);else{setNotice("Media uploaded to the library as an unpublished item.");await refresh();}}}}}/></label></div>{galleryDraft&&<form className="tem-editor-form" onSubmit={async e=>{e.preventDefault();const {error}=await supabase!.from("gallery_items").update({title:galleryDraft.title||null,category:galleryDraft.category||"general",alt_text:galleryDraft.alt_text||null,sort_order:Number(galleryDraft.sort_order||0),is_published:Boolean(galleryDraft.is_published),image_url:galleryDraft.image_url}).eq("id",galleryDraft.id);if(error)setNotice(error.message);else{setGalleryDraft(null);setNotice("Media record updated.");await refresh();}}}><div className="tem-panel-head"><h2>Edit media item</h2><button type="button" onClick={()=>setGalleryDraft(null)}><X size={15}/></button></div><label>Title<input value={galleryDraft.title||""} onChange={e=>setGalleryDraft({...galleryDraft,title:e.target.value})}/></label><label>Category<input value={galleryDraft.category||"general"} onChange={e=>setGalleryDraft({...galleryDraft,category:e.target.value})}/></label><label>Alt text<input value={galleryDraft.alt_text||""} onChange={e=>setGalleryDraft({...galleryDraft,alt_text:e.target.value})}/></label><label>Image or video URL<input value={galleryDraft.image_url} onChange={e=>setGalleryDraft({...galleryDraft,image_url:e.target.value})}/></label>{galleryDraft.image_url&&<ContentMediaPreview url={galleryDraft.image_url} alt={galleryDraft.alt_text||"Media preview"} controls/>}<label className="tem-upload-label"><Upload size={15}/> Replace file<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm" onChange={async e=>{const f=e.target.files?.[0];if(f){const url=await upload(f);if(url)setGalleryDraft({...galleryDraft,image_url:url});}}}/></label><label>Sort order<input type="number" value={galleryDraft.sort_order||0} onChange={e=>setGalleryDraft({...galleryDraft,sort_order:e.target.value})}/></label><label className="tem-check"><input type="checkbox" checked={galleryDraft.is_published} onChange={e=>setGalleryDraft({...galleryDraft,is_published:e.target.checked})}/> Published on public gallery</label><button type="submit"><Save size={14}/> Save media item</button></form>}<div className="tem-media-grid">{gallery.map(g=><article key={g.id}><ContentMediaPreview url={g.image_url} alt={g.alt_text||""}/><div><b>{g.title||"Untitled media"}</b><small>{g.category} · {g.is_published?"Published":"Unpublished"}</small></div><button onClick={()=>setGalleryDraft({...g})}>Edit</button><button onClick={async()=>{const {error}=await supabase!.from("gallery_items").update({is_published:!g.is_published}).eq("id",g.id);if(error)setNotice(error.message);else await refresh();}}>{g.is_published?"Unpublish":"Publish"}</button><button className="danger" onClick={()=>void deleteRecord("gallery_items",g.id)}><Trash2 size={14}/></button></article>)}</div></div>}
 {tab==="events"&&<div className="tem-two-col"><section className="tem-panel"><div className="tem-panel-head"><h2>Events</h2><button onClick={()=>setEventDraft({title:"",slug:"",description:"",image_url:"",starts_at:"",ends_at:"",is_published:false})}><Plus size={14}/> Add event</button></div>{events.map(x=><article className="tem-list-row" key={x.id}><div><b>{x.title}</b><small>{x.description}</small><small>{x.starts_at?new Date(x.starts_at).toLocaleString("en-ZA"):"Date not set"} · {x.is_published?"Published":"Draft"}</small></div><button onClick={()=>setEventDraft({...x,starts_at:x.starts_at?new Date(x.starts_at).toISOString().slice(0,16):"",ends_at:x.ends_at?new Date(x.ends_at).toISOString().slice(0,16):""})}>Edit</button><button onClick={()=>void deleteRecord("events",x.id)} className="danger"><Trash2 size={14}/></button></article>)}{eventDraft&&<form className="tem-editor-form" onSubmit={async e=>{e.preventDefault();const payload={title:eventDraft.title.trim(),slug:slugify(eventDraft.slug||eventDraft.title),description:eventDraft.description||null,image_url:eventDraft.image_url||null,starts_at:eventDraft.starts_at?new Date(eventDraft.starts_at).toISOString():null,ends_at:eventDraft.ends_at?new Date(eventDraft.ends_at).toISOString():null,is_published:Boolean(eventDraft.is_published)};const result=eventDraft.id?await supabase!.from("events").update(payload).eq("id",eventDraft.id):await supabase!.from("events").insert(payload);if(result.error)setNotice(result.error.message);else{setEventDraft(null);setNotice("Event saved.");await refresh();}}}><label>Event title<input required value={eventDraft.title} onChange={e=>setEventDraft({...eventDraft,title:e.target.value})}/></label><label>URL slug<input value={eventDraft.slug} onChange={e=>setEventDraft({...eventDraft,slug:e.target.value})}/></label><label>Description<textarea value={eventDraft.description||""} onChange={e=>setEventDraft({...eventDraft,description:e.target.value})}/></label><label>Image URL<input value={eventDraft.image_url||""} onChange={e=>setEventDraft({...eventDraft,image_url:e.target.value})}/></label><label className="tem-upload-label"><Upload size={14}/> Upload event image<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={async e=>{const file=e.target.files?.[0];if(file){const url=await upload(file);if(url)setEventDraft((d:any)=>({...d,image_url:url}));}}}/></label><label>Starts at<input type="datetime-local" value={eventDraft.starts_at||""} onChange={e=>setEventDraft({...eventDraft,starts_at:e.target.value})}/></label><label>Ends at<input type="datetime-local" value={eventDraft.ends_at||""} onChange={e=>setEventDraft({...eventDraft,ends_at:e.target.value})}/></label><label className="tem-check"><input type="checkbox" checked={eventDraft.is_published} onChange={e=>setEventDraft({...eventDraft,is_published:e.target.checked})}/> Published</label><div className="tem-editor-actions"><button type="submit"><Save size={14}/> Save event</button><button type="button" onClick={()=>setEventDraft(null)}>Cancel</button></div></form>}</section><section className="tem-panel"><div className="tem-panel-head"><h2>Promotions</h2><button onClick={()=>setPromotionDraft({title:"",description:"",image_url:"",starts_at:"",ends_at:"",is_published:false})}><Plus size={14}/> Add promotion</button></div>{promotions.map(x=><article className="tem-list-row" key={x.id}><div><b>{x.title}</b><small>{x.description}</small><small>{x.is_published?"Published":"Draft"}</small></div><button onClick={()=>setPromotionDraft({...x,starts_at:x.starts_at?new Date(x.starts_at).toISOString().slice(0,16):"",ends_at:x.ends_at?new Date(x.ends_at).toISOString().slice(0,16):""})}>Edit</button><button onClick={()=>void deleteRecord("promotions",x.id)} className="danger"><Trash2 size={14}/></button></article>)}{promotionDraft&&<form className="tem-editor-form" onSubmit={async e=>{e.preventDefault();const payload={title:promotionDraft.title.trim(),description:promotionDraft.description||null,image_url:promotionDraft.image_url||null,starts_at:promotionDraft.starts_at?new Date(promotionDraft.starts_at).toISOString():null,ends_at:promotionDraft.ends_at?new Date(promotionDraft.ends_at).toISOString():null,is_published:Boolean(promotionDraft.is_published)};const result=promotionDraft.id?await supabase!.from("promotions").update(payload).eq("id",promotionDraft.id):await supabase!.from("promotions").insert(payload);if(result.error)setNotice(result.error.message);else{setPromotionDraft(null);setNotice("Promotion saved.");await refresh();}}}><label>Promotion title<input required value={promotionDraft.title} onChange={e=>setPromotionDraft({...promotionDraft,title:e.target.value})}/></label><label>Description / terms<textarea value={promotionDraft.description||""} onChange={e=>setPromotionDraft({...promotionDraft,description:e.target.value})}/></label><label>Image URL<input value={promotionDraft.image_url||""} onChange={e=>setPromotionDraft({...promotionDraft,image_url:e.target.value})}/></label><label className="tem-upload-label"><Upload size={14}/> Upload promotion image<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={async e=>{const file=e.target.files?.[0];if(file){const url=await upload(file);if(url)setPromotionDraft((d:any)=>({...d,image_url:url}));}}}/></label><label>Starts at<input type="datetime-local" value={promotionDraft.starts_at||""} onChange={e=>setPromotionDraft({...promotionDraft,starts_at:e.target.value})}/></label><label>Ends at<input type="datetime-local" value={promotionDraft.ends_at||""} onChange={e=>setPromotionDraft({...promotionDraft,ends_at:e.target.value})}/></label><label className="tem-check"><input type="checkbox" checked={promotionDraft.is_published} onChange={e=>setPromotionDraft({...promotionDraft,is_published:e.target.checked})}/> Published</label><div className="tem-editor-actions"><button type="submit"><Save size={14}/> Save promotion</button><button type="button" onClick={()=>setPromotionDraft(null)}>Cancel</button></div></form>}</section></div>}
 {tab==="orders"&&<OrderBoard orders={orders} logs={notificationLogs} role={role||"staff"} busy={busy} onStatus={updateOrder} onRefresh={refresh} notify={notify} onCollect={o=>{setCollectTarget(o);setTab("collect");}}/>}
 {tab==="collect"&&<CollectionDesk orders={orders} role={role||"staff"} preselect={collectTarget} onDone={refresh} notify={notify} onStatus={updateOrder}/>}
 {tab==="availability"&&<AvailabilityPanel products={products as any} role={role||"staff"} onChanged={refresh} notify={notify}/>}
 {tab==="security"&&<SecurityDevices notify={notify}/>}
 {tab==="settings"&&settingsDraft&&<form className="tem-panel tem-editor-form" onSubmit={saveSettings}><div className="tem-panel-head"><div><h2>Business information & fulfilment</h2><p>These are real business settings. Do not enable checkout until the operating details are verified.</p></div></div><div className="tem-form-grid"><label>Business name<input value={settingsDraft.business_name||""} onChange={e=>setSettingsDraft({...settingsDraft,business_name:e.target.value})}/></label><label>Tagline<input value={settingsDraft.tagline||""} onChange={e=>setSettingsDraft({...settingsDraft,tagline:e.target.value})}/></label><label>Phone<input value={settingsDraft.phone||""} onChange={e=>setSettingsDraft({...settingsDraft,phone:e.target.value})}/></label><label>WhatsApp number<input value={settingsDraft.whatsapp_number||""} onChange={e=>setSettingsDraft({...settingsDraft,whatsapp_number:e.target.value})}/></label><label>Email<input type="email" value={settingsDraft.email||""} onChange={e=>setSettingsDraft({...settingsDraft,email:e.target.value})}/></label><label>Address<input value={settingsDraft.address||""} onChange={e=>setSettingsDraft({...settingsDraft,address:e.target.value})}/></label><label className="wide">Opening hours (JSON)<textarea rows={4} value={openingHoursText} onChange={e=>setOpeningHoursText(e.target.value)}/></label></div><div className="tem-setting-switches"><label><input type="checkbox" checked={settingsDraft.orders_enabled} onChange={e=>setSettingsDraft({...settingsDraft,orders_enabled:e.target.checked})}/> Online orders enabled</label><label><input type="checkbox" checked={settingsDraft.collection_enabled} onChange={e=>setSettingsDraft({...settingsDraft,collection_enabled:e.target.checked})}/> Collection enabled</label><label><input type="checkbox" checked={settingsDraft.delivery_enabled} onChange={e=>setSettingsDraft({...settingsDraft,delivery_enabled:e.target.checked})}/> Delivery enabled</label></div><p className="tem-muted">Customer ready-for-collection email updates use Resend. The owner must configure RESEND_API_KEY and TEM_NOTIFICATION_FROM in Supabase Edge Function Secrets. Never enter provider keys in this business profile form. Staff can use the WhatsApp contact link as a manual fallback.</p><button type="submit" disabled={busy}><Save size={15}/> Save business settings</button></form>}
 {tab==="team"&&role==="owner"&&<div className="tem-panel"><div className="tem-panel-head"><div><h2>Staff access</h2><p>Invite by email. Each person receives an individual account; shared passwords are not used.</p></div></div><form className="tem-invite-form" onSubmit={inviteStaff}><label>Team member name<input value={staffName} onChange={e=>setStaffName(e.target.value)} required/></label><label>Email address<input type="email" value={staffEmail} onChange={e=>setStaffEmail(e.target.value)} required/></label><label>Access level<select value={staffRole} onChange={e=>setStaffRole(e.target.value as any)}><option value="staff">Staff — order operations</option><option value="manager">Manager — catalogue & content</option></select></label><button disabled={busy}><Plus size={15}/> Send invitation</button></form><div className="tem-table-list">{staff.map(s=><article key={s.user_id}><div><b>{s.display_name||s.user_id.slice(0,8)}</b><small>{s.role} · {s.is_active?"Active":"Disabled"} · {s.user_id}</small></div>{s.role!=="owner"&&<div className="tem-staff-actions"><button type="button" onClick={()=>void sendStaffPasswordReset(s.user_id)} disabled={busy}>Send password link</button><button type="button" onClick={()=>void setStaffActive(s.user_id,!s.is_active)}>{s.is_active?"Disable":"Restore"} access</button><TeamDevices userId={s.user_id} name={s.display_name||"this team member"} notify={notify}/></div>}</article>)}</div></div>}
 </section></div></main>;
}
