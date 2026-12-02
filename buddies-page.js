/* Mutual buddy list for logged-in YJ's World members. */
(() => {
"use strict";
const API="https://api.yjs-world.net", token=localStorage.getItem("yjs_world_member_token");
const $=id=>document.getElementById(id);
const status=message=>{$("buddyStatus").textContent=message};
async function request(path,options={}) {
    const res=await fetch(API+path,{...options,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token}});
    const data=await res.json().catch(()=>null);
    if(!res.ok)throw Error(data?.error||"Request failed ("+res.status+").");
    return data;
}
function action(label,id,verb) {
    const b=document.createElement("button");
    b.type="button";b.textContent=label;
    b.addEventListener("click",async()=>{
        b.disabled=true;
        try{
            await request("/api/buddies/"+encodeURIComponent(id)+(verb==="accept"?"/accept":""),{method:verb==="accept"?"POST":"DELETE"});
            await load();status("Buddy list updated.");
        }catch(error){status(error.message);b.disabled=false}
    });
    return b;
}
function link(url,text) {
    const a=document.createElement("a");a.href=url;a.textContent=text;return a;
}
function render(id,items,empty) {
    const area=$(id);area.replaceChildren();
    if(!items.length){const p=document.createElement("p");p.textContent=empty;area.append(p);return}
    for(const item of items) {
        const member=item.member;
        const row=document.createElement("div");row.className="buddy-item";
        row.append(link("profile.html?id="+encodeURIComponent(member._id),member.username));
        if(id==="incoming"){
            row.append(action("Accept",member._id,"accept"),action("Decline",member._id,"remove"));
        }else if(id==="outgoing"){
            row.append(action("Cancel Request",member._id,"remove"));
        }else{
            row.append(link("messages.html?with="+encodeURIComponent(member._id),"Message"),
                action("Remove Buddy",member._id,"remove"));
        }
        area.append(row);
    }
}
async function load(){
    const data=await request("/api/buddies/me");
    render("incoming",data.connections.filter(c=>c.status==="incoming"),"No incoming buddy requests.");
    render("buddies",data.connections.filter(c=>c.status==="buddies"),"No buddies yet. Visit a member profile to send a request.");
    render("outgoing",data.connections.filter(c=>c.status==="outgoing"),"No pending sent requests.");
    status("");
}
if(!token)status("Log in to a member account on the homepage to view your buddies.");
else load().catch(error=>status(error.message));
})();