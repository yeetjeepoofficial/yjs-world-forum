const API_BASE = "https://api.yjs-world.net";
const $ = id => document.getElementById(id);
let auth = null, threads = [], page = 1, loading = false;
let memberRoles = new Map();
const PAGE_SIZE = 25;
async function api(path, options = {}) {
    const response = await fetch(API_BASE + path, { ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || `Request failed (${response.status}).`);
    return data;
}
async function loadAuth() {
    auth = null;
    for (const [key, endpoint] of [["yjs_world_owner_token", "/api/owner/me"], ["yjs_world_member_token", "/api/me"]]) {
        const token = localStorage.getItem(key);
        if (!token) continue;
        try {
            const data = await api(endpoint, { headers: { Authorization: `Bearer ${token}` } });
            auth = {
                token,
                username: data.username || data.member?.username || "Member",
                role: data.role || data.member?.role || "member",
                memberId: data.member?._id || null
            };
            break;
        } catch (error) { console.warn("Authentication check failed:", error); }
    }
    if (auth && ["admin", "co-owner"].includes(auth.role)) {
        try {
            const people = await api("/api/members");
            memberRoles = new Map(people.map(person => [person._id, person.role || "member"]));
        } catch (error) {
            console.warn("Could not load member roles for forum moderation:", error);
            memberRoles = new Map();
        }
    } else {
        memberRoles = new Map();
    }
    $("newThread").hidden = !auth;
    renderThreads();
    $("authStatus").textContent = auth ? `Logged in as ${auth.username}` : "Log in to create a forum or submit replies.";
    if (!auth) $("createSection").hidden = true;
}
function status(id, message, error = false) {
    const element = $(id); element.textContent = message; element.hidden = !message;
    element.classList.toggle("error", error);
}
function dateLabel(value) {
    const date = new Date(value || "");
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}
function canDeleteForum(thread) {
    if (!auth || !["owner", "co-owner", "admin"].includes(auth.role)) return false;
    if (auth.role === "owner") return true;
    if (thread.authorId && thread.authorId === auth.memberId) return true;
    const authorRole = thread.authorId == null ? "owner" : memberRoles.get(thread.authorId);
    if (auth.role === "co-owner") return authorRole === "member" || authorRole === "admin";
    return authorRole === "member";
}

async function deleteForum(thread, button) {
    if (!canDeleteForum(thread) || button.disabled) return;
    const title = thread.title || "Untitled forum";
    if (!confirm(`Delete the forum "${title}" and all of its replies? This cannot be undone.`)) return;
    button.disabled = true;
    status("listStatus", `Deleting "${title}"...`);
    try {
        await api(`/api/threads/${encodeURIComponent(thread._id)}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${auth.token}` }
        });
        threads = threads.filter(item => item._id !== thread._id);
        renderThreads();
    } catch (error) {
        status("listStatus", `Could not delete "${title}": ${error.message}`, true);
        button.disabled = false;
    }
}

function renderThreads() {
    const query = $("search").value.trim().toLowerCase();
    const filtered = threads.filter(t => [t.title,t.subtitle,t.author].some(v => String(v || "").toLowerCase().includes(query)));
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    page = Math.min(Math.max(1,page),pages);
    $("forumRows").replaceChildren();
    for (const thread of filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE)) {
        const row = document.createElement("tr");
        const info = row.insertCell();
        for (const [active,label,cls] of [[thread.pinned,"STICKY","pinned"],[thread.locked,"LOCKED","locked"]]) {
            if (!active) continue;
            const tag = document.createElement("span"); tag.className = `tag ${cls}`; tag.textContent = label; info.append(tag);
        }
        const link = document.createElement("a"); link.href = `thread.html?id=${encodeURIComponent(thread._id)}`; link.textContent = thread.title || "Untitled forum"; info.append(link);
        const subtitle = document.createElement("div"); subtitle.textContent = thread.subtitle || ""; info.append(subtitle);
        const author = document.createElement("div"); author.className = "small"; author.textContent = `Created by ${thread.author || "Unknown member"}`; info.append(author);
        if (canDeleteForum(thread)) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "forum-delete";
            button.textContent = "Delete Forum";
            button.setAttribute("aria-label", `Delete forum: ${thread.title || "Untitled forum"}`);
            button.addEventListener("click", () => deleteForum(thread, button));
            info.append(button);
        }
        row.insertCell().textContent = Number.isFinite(thread.replyCount) ? String(thread.replyCount) : "—";
        row.insertCell().textContent = dateLabel(thread.lastActivity || thread.created);
        $("forumRows").append(row);
    }
    $("forumTable").hidden = !filtered.length;
    status("listStatus", filtered.length ? "" : query ? "No matching forums." : "No forums yet. Create the first one!");
    $("pageStatus").textContent = `${filtered.length} forum(s) · Page ${page} of ${pages}`;
    $("previous").disabled = page <= 1; $("next").disabled = page >= pages;
}
async function loadThreads() {
    if (loading) return;
    loading = true; $("refresh").disabled = true;
    try {
        const data = await api("/api/threads");
        const list = Array.isArray(data) ? data : data?.threads;
        if (!Array.isArray(list)) throw new Error("Invalid forum listing response.");
        threads = list.filter(t => t && typeof t._id === "string" && /^[a-f0-9]{24}$/i.test(t._id));
        threads.sort((a,b) => Number(Boolean(b.pinned))-Number(Boolean(a.pinned)) || (Date.parse(b.lastActivity || b.created)||0)-(Date.parse(a.lastActivity || a.created)||0));
        renderThreads();
    } catch (error) { status("listStatus", `Unable to load forums: ${error.message}`, true); }
    finally { loading = false; $("refresh").disabled = false; }
}
function preview() {
    $("previewTitle").textContent = $("title").value || "Your forum title";
    $("previewSubtitle").textContent = $("subtitle").value || "Your subtitle";
    $("previewMarquee").textContent = $("marquee").value || "*** Your green text bar ***";
}
for (const id of ["title","subtitle","marquee"]) $(id).addEventListener("input",preview);
$("search").addEventListener("input",()=>{page=1;renderThreads();});
$("previous").addEventListener("click",()=>{page--;renderThreads();});
$("next").addEventListener("click",()=>{page++;renderThreads();});
$("refresh").addEventListener("click",loadThreads);
$("newThread").addEventListener("click",()=>{if(auth){$("createSection").hidden=false;$("title").focus();}});
$("cancel").addEventListener("click",()=>{$("createSection").hidden=true;});
$("createForm").addEventListener("submit",async event=>{
    event.preventDefault(); if(!auth || $("submitThread").disabled) return;
    const body = Object.fromEntries(["title","subtitle","marquee","text"].map(id=>[id,$(id).value.trim()]));
    if(!body.title || !body.text){status("createStatus","Enter a title and opening post.",true);return;}
    $("submitThread").disabled=true; status("createStatus","Creating forum...");
    try {
        const result = await api("/api/threads",{method:"POST",headers:{Authorization:`Bearer ${auth.token}`},body:JSON.stringify(body)});
        const id = result?._id || result?.thread?._id;
        if(typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id)) throw new Error("The server did not return a valid forum ID. Refresh before trying again.");
        location.href=`thread.html?id=${encodeURIComponent(id)}`;
    } catch(error){status("createStatus",error.message,true);}
    finally{$("submitThread").disabled=false;}
});
loadAuth(); loadThreads();
