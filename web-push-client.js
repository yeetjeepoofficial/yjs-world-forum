/* Opt-in Web Push settings and iOS installation instructions for YJ's World */
(() => {
 const API="https://api.yjs-world.net", $=id=>document.getElementById(id);
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||
  (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 const standalone=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
 const supported=()=>("serviceWorker" in navigator)&&("PushManager" in window)&&("Notification" in window);
 const token=()=>localStorage.getItem("yjs_world_member_token");
 let conf=null,pending=false;
 const status=msg=>{if($("webPushStatus"))$("webPushStatus").textContent=msg};
 const hideGuide=()=>{if($("iosInstallGuide"))$("iosInstallGuide").hidden=true};
 function guide(force=false){
  if(!ios||standalone()||!$("iosInstallGuide"))return;
  if(!force&&(localStorage.getItem("yjs_push_guide_never")==="yes"||
   Date.now()<Number(localStorage.getItem("yjs_push_guide_later")||0)))return;
  $("iosInstallGuide").hidden=false;
 }
 function keyBytes(key){
  const string=atob((key+"=".repeat((4-key.length%4)%4)).replace(/-/g,"+").replace(/_/g,"/"));
  return Uint8Array.from(string,c=>c.charCodeAt(0));
 }
 async function member(){
  if(!token())return false;
  try{
   const r=await fetch(API+"/api/me",{headers:{Authorization:"Bearer "+token()}});
   if(!r.ok)return false;
   const user=await r.json();
   return Boolean(user.member?._id);
  }catch{return false}
 }
 async function sw(){
  const reg=await navigator.serviceWorker.register("/sw.js",{scope:"/"});
  return {reg,sub:await reg.pushManager.getSubscription()};
 }
 async function request(path,payload,auth=token()){
  const res=await fetch(API+path,{method:"POST",headers:{
   "Content-Type":"application/json",Authorization:"Bearer "+auth
  },body:JSON.stringify(payload)});
  const data=await res.json().catch(()=>null);
  if(!res.ok)throw Error(data?.error||"Push API failed ("+res.status+").");
  return data;
 }
 async function refresh(){
  if(pending)return;pending=true;
  try {
   if(ios&&!standalone())guide();
   const enable=$("enablePush"),disable=$("disablePush");
   if(!enable||!disable)return;
   const logged=await member();
   enable.disabled=!supported()||!conf?.enabled||!logged||Notification.permission==="denied";
   if(!supported()){disable.hidden=true;status("This browser doesn't support Web Push.");return}
   if(!conf?.enabled){disable.hidden=true;status("The server's push credentials are not configured yet.");return}
   if(!logged){disable.hidden=true;enable.hidden=false;status("Log in as a member to enable push notifications.");return}
   const {sub}=await sw();
   let active=false;
   if(sub && Notification.permission==="granted"){
    try {
     const state=await request("/api/push/status",{endpoint:sub.endpoint});
     active=state.linked===true;
    } catch { active=false; }
   }
   enable.hidden=active;disable.hidden=!active;
   status(active?"Push is enabled on this device.":
    Notification.permission==="denied"?"Notifications are blocked in device/browser settings.":
    ios&&!standalone()?"First add YJ's World to the Home Screen and open its icon.":
    "Push notifications are off on this device.");
  }catch(error){status("Could not check push settings: "+error.message)}
  finally{pending=false}
 }
 async function enable(){
  if(ios&&!standalone()){guide(true);status("Open the Home Screen web app to enable iOS push.");return}
  if(!supported()||!conf?.enabled||!token()){status("Push isn't ready. Please log in as a member.");return}
  $("enablePush").disabled=true;
  try {
   // Permission must be requested directly from the user's click.
   const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
   if(permission!=="granted"){status("Permission wasn't granted.");return}
   const {reg,sub}=await sw();
   const subscription=sub||await reg.pushManager.subscribe({
    userVisibleOnly:true,applicationServerKey:keyBytes(conf.publicKey)
   });
   await request("/api/push/subscribe",{subscription:subscription.toJSON()});
   status("Push enabled for new private messages.");
  }catch(error){status("Could not enable push: "+error.message)}
  finally{$("enablePush").disabled=false;await refresh()}
 }
 async function disable(){
  $("disablePush").disabled=true;
  try{
   const {sub}=await sw();
   if(sub){
    await request("/api/push/unsubscribe",{endpoint:sub.endpoint});
    await sub.unsubscribe();
   }
   status("Push disabled on this device.");
  }catch(error){status("Could not disable push: "+error.message)}
  finally{$("disablePush").disabled=false;await refresh()}
 }
 $("enablePush")?.addEventListener("click",enable);
 $("disablePush")?.addEventListener("click",disable);
 $("showInstallGuide")?.addEventListener("click",()=>guide(true));
 $("installLater")?.addEventListener("click",()=>{
  localStorage.setItem("yjs_push_guide_later",String(Date.now()+7*86400000));hideGuide()
 });
 $("installNever")?.addEventListener("click",()=>{
  localStorage.setItem("yjs_push_guide_never","yes");hideGuide()
 });
 if(ios&&!standalone()){if($("showInstallGuide"))$("showInstallGuide").hidden=false;guide()}
 // Capture member sign-out before the homepage removes its stored token.
 document.addEventListener("click",event=>{
  if(!event.target.closest("#memberLogout")||!supported()||!token())return;
  const oldToken=token();
  void sw().then(async({sub})=>{
   if(!sub)return;
   try{await request("/api/push/unsubscribe",{endpoint:sub.endpoint},oldToken)}catch{}
   await sub.unsubscribe().catch(()=>{});
  }).catch(()=>{});
 },true);
 void(async()=>{
  try{
   const r=await fetch(API+"/api/push/config");
   if(r.ok)conf=await r.json();
  }catch{}
  await refresh();
 })().catch(()=>{});
 setInterval(()=>{if(!document.hidden)refresh()},30000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
})();