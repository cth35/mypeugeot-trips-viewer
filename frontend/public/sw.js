// Network-only. Never cache trip data or replay an upload.
self.addEventListener("fetch", event => {
  if (event.request.mode === "navigate" && event.request.method === "GET") {
    event.respondWith(fetch(event.request).catch(() => new Response(
      "Raspberry inaccessible. Reconnecte le Wi-Fi et vérifie le dernier import avant de partager à nouveau.",
      {status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}}
    )));
  }
});
