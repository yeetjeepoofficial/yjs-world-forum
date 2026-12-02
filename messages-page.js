const API_BASE = "https://api.yjs-world.net";
const $ = id => document.getElementById(id);
let auth = null;
let currentPeer = null;
let blockedByYou = false;
let busy = false;
let latestMessageId = "";
let pollInFlight = false;
const peerParam = new URLSearchParams(location.search).get("with");
async function api(url, options = {}) {
    const response = await fetch(API_BASE + url,{
        ...options,
        headers:{"Content-Type":"application/json", ...(options.headers||{}),
            ...(auth?{Authorization:"Bearer "+auth.token}:{})}
    });
    const body = await response.json().catch(()=>null);
    if(!response.ok) throw new Error(body?.error||"Request failed ("+response.status+").");
    return body;
}
async function verifyAuth() {
    for(const key of ["yjs_world_member_token"]) {
        const token=localStorage.getItem(key);
        if(!token)continue;
        try {
            const response=await fetch(API_BASE+"/api/me",{headers:{Authorization:"Bearer "+token}});
            if(!response.ok)continue;
            const user=await response.json();
            if(user.type==="owner")continue;
            auth={token,userId:String(user.member?._id||""),name:user.username};
            return;
        }catch{}
    }
}
function node(tag, cls, text) {
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    return el;
}
function fmt(value) {
    const d=new Date(value);
    return Number.isNaN(d.getTime())?"":d.toLocaleString();
}
async function loadContacts() {
    const data=await api("/api/messages/conversations");
    $("contacts").replaceChildren();
    if(!data.conversations.length)$("contacts").append(node("p","small","No conversations yet. Visit a member profile to send a message."));
    for(const c of data.conversations) {
        const b=node("button","contact"+(currentPeer===c.member._id?" active":""),c.member.username+(c.unread?" ("+c.unread+" unread)":""));
        b.type="button";
        b.addEventListener("click",()=>openPeer(c.member._id));
        $("contacts").append(b);
    }
}
async function openPeer(id, quiet=false) {
    if(!/^[a-f0-9]{24}$/i.test(id||"") || id===auth.userId)return;
    if(busy)return;
    const oldPeer=currentPeer;
    currentPeer=id;
    const history=$("messageHistory");
    try {
        const data=await api("/api/messages/with/"+encodeURIComponent(id));
        if(currentPeer!==id)return;
        blockedByYou=data.blockedByYou;
        $("conversationTitle").textContent=data.member.username;
        const protectedPeer=data.member.role==="co-owner" || data.member.role==="owner";
        $("blockUser").hidden=protectedPeer;
        $("blockUser").textContent=blockedByYou?"Unblock Member":"Block Member";
        $("sendMessageForm").hidden=blockedByYou;
        const last=data.messages.at(-1)?._id||"";
        if(last!==latestMessageId || oldPeer!==id || !quiet){
            history.replaceChildren();
            for(const m of data.messages){
                const bubble=node("div","bubble"+(m.senderId===auth.userId?" mine":""));
                bubble.append(node("span","small",(m.senderId===auth.userId?"You":data.member.username)+" · "+fmt(m.created)));
                bubble.append(node("div","",m.text));
                history.append(bubble);
            }
            if(!data.messages.length)history.append(node("p","small","No messages yet. Say hello!"));
            history.scrollTop=history.scrollHeight;
            latestMessageId=last;
        }
        const url=new URL(location.href);url.searchParams.set("with",id);
        window.history.replaceState(null,"",url.pathname+url.search);
        if(!quiet)await loadContacts();
        $("dmStatus").textContent="";
    }catch(e){
        currentPeer=oldPeer;
        if(!quiet)$("dmStatus").textContent=e.message;
    }
}
async function loadNotifications() {
    const data=await api("/api/notifications");
    $("unreadCount").textContent=data.unread?"("+data.unread+" unread)":"";
    $("markAllRead").hidden=!data.unread;
    const area=$("notificationsList");
    area.replaceChildren();
    if(!data.notifications.length)area.append(node("p","small","No notifications yet."));
    for(const item of data.notifications){
        const row=node("div","notif"+(item.read?"":" unread"));
        const a=node("a","",item.text);
        // Only allow relative, known-site destinations issued by our server.
        if(typeof item.link==="string" && (/^messages\.html\?with=[0-9a-f]{24}$/i.test(item.link)||/^profile\.html\?id=[0-9a-f]{24}$/i.test(item.link))) a.href=item.link;
        else a.href="messages.html";
        a.addEventListener("click",()=>{
            if(!item.read)api("/api/notifications/"+item._id+"/read",{method:"PATCH"}).catch(()=>{});
        });
        row.append(a,node("div","small",fmt(item.created)));
        area.append(row);
    }
}
$("sendMessageForm").addEventListener("submit",async event=>{
    event.preventDefault();
    if(!currentPeer||busy||blockedByYou)return;
    const text=$("messageText").value.trim();
    if(!text || text.length>2000)return;
    busy=true;$("sendMessage").disabled=true;$("dmStatus").textContent="Sending...";
    try{
        await api("/api/messages/with/"+encodeURIComponent(currentPeer),{method:"POST",body:JSON.stringify({text})});
        $("messageText").value="";
        busy=false;
        await openPeer(currentPeer);
        $("dmStatus").textContent="Message sent.";
        await loadContacts();
    }catch(e){$("dmStatus").textContent=e.message}
    finally{busy=false;$("sendMessage").disabled=false}
});
$("blockUser").addEventListener("click",async()=>{
    if(!currentPeer||busy)return;
    const label=blockedByYou?"Unblock":"Block";
    if(!confirm(label+" this member for private messages?"))return;
    try{
        await api("/api/messages/block/"+encodeURIComponent(currentPeer),{method:blockedByYou?"DELETE":"POST"});
        blockedByYou=!blockedByYou;
        $("blockUser").textContent=blockedByYou?"Unblock Member":"Block Member";
        $("sendMessageForm").hidden=blockedByYou;
        $("dmStatus").textContent=blockedByYou?"Member blocked.":"Member unblocked.";
    }catch(e){$("dmStatus").textContent=e.message}
});
$("markAllRead").addEventListener("click",async()=>{
    try{await api("/api/notifications/read-all",{method:"PATCH"});await loadNotifications()}
    catch(e){$("notificationsStatus").textContent=e.message}
});
async function refresh(){
    if(pollInFlight || !auth || document.hidden)return;
    pollInFlight=true;
    try{
        await Promise.all([loadContacts(),loadNotifications()]);
        if(currentPeer && !busy)await openPeer(currentPeer,true);
    }catch(e){$("dmStatus").textContent=e.message}
    finally{pollInFlight=false}
}
async function start(){
    await verifyAuth();
    if(!auth){$("loginNotice").textContent="Log in with a member account on the homepage to use private messages and notifications.";return}
    $("loginNotice").hidden=true;$("messaging").hidden=false;
    await refresh();
    if(peerParam && peerParam!==auth.userId)await openPeer(peerParam);
    setInterval(refresh,15000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
}
start().catch(e=>{$("loginNotice").textContent=e.message});
