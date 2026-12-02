async function readForumImageFile(file) {
    if (!file) return null;
    if (!["image/png","image/jpeg","image/webp","image/gif"].includes(file.type))
        throw new Error("Upload a PNG, JPEG, WebP or GIF image.");
    if (file.size > 10 * 1024 * 1024) throw new Error("Image must be 10 MB or smaller.");
    return new Promise((resolve,reject)=>{
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Unable to read selected image."));
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(file);
    });
}
const API_BASE = "https://api.yjs-world.net";
const $ = id => document.getElementById(id);
const id = new URLSearchParams(location.search).get("id");
const base = "/api/threads/" + encodeURIComponent(id || "");
let auth = null, thread = null, page = 1, total = 0, loading = false, pending = false, timer;
let authorRoleCache = new Map(), editAllowed = false, editCheckSerial = 0;
async function api(path, options = {}) {
    const response = await fetch(API_BASE + path, {...options, headers:{"Content-Type":"application/json", ...(options.headers || {})}});
    const data = await response.json().catch(()=>null);
    if (!response.ok) { const error = new Error(data?.error || `Request failed (${response.status}).`); error.status = response.status; throw error; }
    return data;
}
async function loadAuth() {
    for (const key of ["yjs_world_owner_token", "yjs_world_member_token"]) {
        try { const token = localStorage.getItem(key); if (!token) continue;
            const data = await api("/api/me", {headers:{Authorization:`Bearer ${token}`}});
            auth = {token, username:data.username, role:data.role, memberId:data.member?._id || null}; break;
        } catch (error) { console.warn(error); }
    }
    updateComposer();
    updateEditPermissions();
}
async function updateEditPermissions() {
    const check = ++editCheckSerial;
    let allowed = false;
    if (thread && auth) {
        if (auth.role === "owner") allowed = true;
        else if (auth.memberId && String(thread.authorId) === String(auth.memberId)) allowed = true;
        else if (["admin", "co-owner"].includes(auth.role) && thread.authorId) {
            try {
                if (!authorRoleCache.has(String(thread.authorId))) {
                    const author = await api("/api/members/" + encodeURIComponent(thread.authorId));
                    authorRoleCache.set(String(thread.authorId), author.role || "member");
                }
                const targetRole = authorRoleCache.get(String(thread.authorId));
                allowed = auth.role === "co-owner"
                    ? ["member", "admin"].includes(targetRole)
                    : targetRole === "member";
            } catch (error) {
                console.warn("Could not check forum edit permissions:", error);
            }
        }
    }
    if (check !== editCheckSerial) return;
    editAllowed = allowed;
    $("editForum").hidden = !allowed;
    if (!allowed) $("editFieldsSection").hidden = true;
}
let stickyBusy = false;
function updateSticky() {
    const button = $("sticky");
    button.hidden = !thread || !["owner", "co-owner", "admin"].includes(auth?.role);
    button.disabled = stickyBusy;
    button.textContent = thread?.pinned ? "Unsticky Thread" : "Sticky Thread";
}
function updateComposer() {
    updateSticky();
    $("replyForm").hidden = !auth || !thread || thread.locked;
    $("authStatus").textContent = thread?.locked ? "This forum is locked." : auth ? `Logged in as ${auth.username}` : "Log in to submit posts.";
}
function post(item, opening = false) {
    const box = document.createElement("article");
    box.className = "post";

    const meta = document.createElement("div");
    meta.className = "post-meta";

    const author = document.createElement(
        item.authorId ? "a" : "strong"
    );

    author.textContent = item.author || "Unknown member";

    if (item.authorId) {
        author.href =
            "profile.html?id=" +
            encodeURIComponent(item.authorId);
    }

    const date = new Date(item.created);

    meta.append(
        author,
        document.createTextNode(
            (opening ? " | Opening post" : "") +
            (Number.isNaN(date.getTime())
                ? ""
                : " | " + date.toLocaleString())
        )
    );

    if (
        !opening &&
        item._id &&
        ["owner", "co-owner"].includes(auth?.role)
    ) {
        const del = document.createElement("button");

        del.className = "delete-reply";
        del.textContent = "Delete";
        del.type = "button";

        del.onclick = async () => {
            if (!confirm("Permanently delete this comment?")) {
                return;
            }

            del.disabled = true;

            try {
                await api(
                    "/api/replies/" +
                    encodeURIComponent(item._id),
                    {
                        method: "DELETE",
                        headers: {
                            Authorization: `Bearer ${auth.token}`
                        }
                    }
                );

                await load();

            } catch (error) {
                alert(error.message);
                del.disabled = false;
            }
        };

        meta.appendChild(del);
    }

    const text = document.createElement("div");
    text.className = "post-text";
    text.textContent = item.text || "";

    box.append(meta, text);
    if (!opening && /^[0-9a-f]{24}$/i.test(item.imageId || "")) {
        const image = document.createElement("img");
        image.className = "reply-image";
        image.alt = "Image attached to reply";
        image.loading = "lazy";
        image.src = API_BASE + "/api/post-images/" + item.imageId;
        box.append(image);
    }
    return box;
}
async function load() {
    if (loading) { pending=true; return; } loading=true;
    try {
        const [t, r] = await Promise.all([api(base),api(base+"/replies?page="+page)]);
        thread=t; total=r.total; const max=Math.max(1,Math.ceil(total/50));
        if(page>max) {page=max; pending=true; return;}
        $("title").textContent=t.title; $("subtitle").textContent=t.subtitle || "";
        if($("marquee").textContent !== (t.marquee || "")) $("marquee").textContent=t.marquee || "";
        $("marquee").parentElement.hidden=!t.marquee;
        document.title=t.title+" - YJ's World";
        $("flags").textContent=[t.pinned?"[STICKY]":"",t.locked?"[Locked]":""].filter(Boolean).join(" ");
        $("opening").replaceChildren(post(t,true)); $("replies").replaceChildren(...r.replies.map(x=>post(x)));
        $("pages").textContent=`Page ${page} of ${max} | ${total} replies`;
        $("prev").disabled=page<=1; $("next").disabled=page>=max;
        $("status").hidden=true; $("discussion").hidden=false; updateComposer();
        await updateEditPermissions();
    } catch(error) { $("status").hidden=false; $("status").className="status error"; $("status").textContent=error.message;
        if(error.status===404) {thread=null; $("discussion").hidden=true; $("title").textContent="Forum not found"; updateEditPermissions();} }
    finally {loading=false; if(pending){pending=false; load();}}
}
$("editForum").addEventListener("click", () => {
    if (!thread || !editAllowed) return;
    $("editTitle").value = thread.title || "";
    $("editSubtitle").value = thread.subtitle || "";
    $("editMarquee").value = thread.marquee || "";
    $("editFieldsSection").hidden = false;
    $("editFieldsStatus").hidden = true;
    $("editTitle").focus();
});
$("cancelFields").addEventListener("click", () => {
    $("editFieldsSection").hidden = true;
});
$("editFieldsForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!thread || !auth || !editAllowed || $("saveFields").disabled) return;
    const values = {
        title: $("editTitle").value.trim(),
        subtitle: $("editSubtitle").value.trim(),
        marquee: $("editMarquee").value.trim()
    };
    const message = $("editFieldsStatus");
    message.hidden = false;
    message.className = "status";
    if (!values.title) {
        message.className = "status error";
        message.textContent = "Forum title cannot be empty.";
        return;
    }
    $("saveFields").disabled = true;
    message.textContent = "Saving header...";
    try {
        await api(base, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${auth.token}` },
            body: JSON.stringify(values)
        });
        $("editFieldsSection").hidden = true;
        await load();
    } catch (error) {
        message.className = "status error";
        message.textContent = "Could not update forum header: " + error.message;
    } finally {
        $("saveFields").disabled = false;
    }
});
$("prev").onclick=()=>{if(page>1){page--;load();}};
$("next").onclick=()=>{if(page<Math.ceil(total/50)){page++;load();}};
$("refresh").onclick=load;
$("sticky").onclick=async()=>{
    if(stickyBusy || !thread || !["owner", "co-owner", "admin"].includes(auth?.role)) return;
    stickyBusy=true; updateSticky(); $("stickyStatus").textContent="Saving...";
    try {
        const result=await api(base+"/sticky",{method:"PATCH",headers:{Authorization:`Bearer ${auth.token}`},body:JSON.stringify({pinned:!thread.pinned})});
        thread.pinned=result.pinned;
        $("stickyStatus").textContent=result.pinned?"Thread stickied.":"Thread unstickied.";
        await load();
    } catch(error) { $("stickyStatus").textContent=error.message; }
    finally {stickyBusy=false;updateSticky();}
};
$("replyForm").onsubmit=async e=>{e.preventDefault(); if(!auth || !thread || thread.locked)return;
    const text=$("reply").value.trim(), file=$("replyImage").files[0];
    if (!text && !file) { $("replyStatus").textContent="Enter a reply or attach an image."; return; }
    $("send").disabled=true; $("replyStatus").textContent="Submitting...";
    try {
        const image=await readForumImageFile(file);
        await api(base+"/replies",{method:"POST",headers:{Authorization:`Bearer ${auth.token}`},body:JSON.stringify({text,image})});
        $("reply").value=""; $("replyImage").value="";
        $("replyStatus").textContent="Post submitted.";
        const r=await api(base+"/replies?page=1");
        page=Math.max(1,Math.ceil(r.total/50)); await load();
    }
    catch(error){$("replyStatus").textContent=error.message;} finally{$("send").disabled=false;}
};
if(!/^[a-f0-9]{24}$/i.test(id || "")){ $("title").textContent="Invalid forum"; $("status").textContent="Select a forum from the forum directory."; }
else {loadAuth().then(load); const events=new EventSource(API_BASE+"/api/events"); const schedule=()=>{clearTimeout(timer);timer=setTimeout(load,500);}; events.addEventListener("open",schedule); events.addEventListener("threads-updated",e=>{try{if(JSON.parse(e.data).threadId===id)schedule();}catch{}});}
