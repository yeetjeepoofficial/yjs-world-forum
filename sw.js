/* YJ's World: push only; existing pages/network are not cached. */
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
 let value={};try{value=event.data?.json()||{}}catch{}
 const path=typeof value.url==="string"&&/^messages\.html\?with=[a-f0-9]{24}$/i.test(value.url)?value.url:"messages.html";
 event.waitUntil(self.registration.showNotification("YJ's World",{
  body:"You have a new private message.",icon:"/favicon.png",
  tag:"yjs-private-message",data:{path}
 }));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const value=event.notification.data?.path;
 const path=typeof value==="string"&&/^messages\.html\?with=[a-f0-9]{24}$/i.test(value)?value:"messages.html";
 const url=new URL("/"+path,self.location.origin).href;
 event.waitUntil((async()=>{
  const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  for(const client of clients) {
   if(new URL(client.url).origin!==self.location.origin)continue;
   if(typeof client.navigate==="function")try{await client.navigate(url);await client.focus();return}catch{}
  }
  await self.clients.openWindow(url);
 })());
});