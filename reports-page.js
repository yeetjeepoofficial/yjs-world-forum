(() => {
"use strict";
const API="https://api.yjs-world.net", $=id=>document.getElementById(id);
let auth=null,reports=[];
function node(tag,text,cls=""){const n=document.createElement(tag);n.textContent=text;n.className=cls;return n}
function validId(id){return /^[0-9a-f]{24}$/i.test(String(id||""))}
async function api(path,method="GET",body=null,token=auth?.token){
 const r=await fetch(API+path,{method,headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const result=await r.json().catch(()=>null);
 if(!r.ok)throw Error(result?.error||"Request failed ("+r.status+").");
 return result;
}
async function identify(){
 for(const [kind,key,endpoint] of [["owner","yjs_world_owner_token","/api/owner/me"],["member","yjs_world_member_token","/api/me"]]){
  const token=localStorage.getItem(key);if(!token)continue;
  try{const data=await api(endpoint,"GET",null,token);
   auth={kind,token,role:kind==="owner"?"owner":data.member?.role||data.role||"member"};return;
  }catch{}
 }
}
function render(){
 const list=$("reportList");list.replaceChildren();
 const selected=$("reportFilter").value;
 const filtered=reports.filter(r=>selected==="all"||(r.status||"open")===selected);
 $("queueStatus").textContent=filtered.length+" report(s) shown.";
 for(const report of filtered){
  const card=node("article","","report-card");
  card.append(node("h3",report.reason||"Report"),node("p","Status: "+(report.status||"open")));
  card.append(node("p","Reported by: "+(report.reporter||"Unknown")),node("p","Reported member: "+(report.reportedUser||"Not specified")));
  if(validId(report.reportedUserId)){const a=node("a","View member profile");a.href="profile.html?id="+encodeURIComponent(report.reportedUserId);card.append(a)}
  card.append(node("p","Created: "+(report.created||"Unknown")),node("p",report.details||""));
  const label=node("label","Status"),select=document.createElement("select");
  for(const val of ["open","handled","dismissed"]){const o=node("option",val);o.value=val;o.selected=(report.status||"open")===val;select.append(o)}
  const noteLabel=node("label","Moderator note"),note=document.createElement("textarea");note.value=report.moderatorNote||"";note.maxLength=3000;
  const save=node("button","Save Review");save.type="button";
  const status=node("span","");status.setAttribute("role","status");
  save.addEventListener("click",async()=>{
   save.disabled=true;
   try{const updated=await api("/api/reports/"+encodeURIComponent(report._id),"PATCH",{status:select.value,moderatorNote:note.value});
    reports=reports.map(r=>r._id===report._id?updated:r);render();$("queueStatus").textContent="Review saved.";
   }catch(e){status.textContent=e.message}finally{save.disabled=false}
  });
  card.append(label,select,noteLabel,note,save,status);list.append(card);
 }
 if(!filtered.length)list.append(node("p","No reports in this category.","small"));
}
async function loadReports(){
 $("queueStatus").textContent="Loading reports...";
 try{const data=await api("/api/reports");if(!Array.isArray(data))throw Error("Unexpected API response");
  reports=data;render();
 }catch(e){$("queueStatus").textContent=e.message}
}
$("reportForm").addEventListener("submit",async e=>{
 e.preventDefault();if(auth?.kind!=="member")return;
 const button=$("submitReport");button.disabled=true;
 const payload={reportedUser:$("reportedUser").value.trim(),reason:$("reportReason").value.trim(),details:$("reportDetails").value.trim()};
 try{await api("/api/reports","POST",payload);$("reportReason").value="";$("reportDetails").value="";$("reportStatus").textContent="Report submitted.";
  if(["admin","co-owner"].includes(auth.role))await loadReports();
 }catch(err){$("reportStatus").textContent=err.message}finally{button.disabled=false}
});
$("reportFilter").addEventListener("change",render);$("refreshReports").addEventListener("click",loadReports);
async function start(){
 await identify();
 if(auth?.kind==="member"){$("memberNotice").hidden=true;$("reportForm").hidden=false}
 else $("memberNotice").textContent=auth?.kind==="owner"?"Owner accounts review reports below.":"Log in with a member account on the homepage to submit a report.";
 const query=new URLSearchParams(location.search).get("user");
 if(query&&query.length<=24)$("reportedUser").value=query;
 if(auth&&["owner","co-owner","admin"].includes(auth.role)){$("staffReports").hidden=false;await loadReports()}
}
start().catch(e=>{$("memberNotice").textContent=e.message});
})();