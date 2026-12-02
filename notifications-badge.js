// Small, optional in-browser unread indicator. Never shows private message contents.
const notifCount = document.getElementById("notificationBadge");
async function refreshNotificationBadge() {
    if (!notifCount || document.hidden) return;
    const token = localStorage.getItem("yjs_world_member_token");
    if (!token) { notifCount.hidden = true; return; }
    try {
        const response = await fetch("https://api.yjs-world.net/api/notifications", {
            headers:{Authorization:"Bearer "+token}
        });
        if (!response.ok) {notifCount.hidden=true;return;}
        const data=await response.json();
        const count=Number(data.unread)||0;
        notifCount.hidden=count===0;
        notifCount.textContent=count>99?"99+":String(count);
        notifCount.setAttribute("aria-label",count+" unread notifications");
    } catch {
        notifCount.hidden=true;
    }
}
refreshNotificationBadge();
setInterval(refreshNotificationBadge,30000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshNotificationBadge()});
