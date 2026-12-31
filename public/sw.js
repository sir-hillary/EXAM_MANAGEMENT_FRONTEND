// The worker itself holds the offline page. Never retain or replay school requests.
const offline = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#17365d"><title>Connection needed</title>
<style>
body{margin:0;display:grid;place-items:center;min-height:100dvh;background:#f1f5f9;color:#17365d;font:1rem/1.55 system-ui}
main{margin:1rem;padding:2rem;max-width:22rem;background:white;border-radius:1.5rem}
h1{font-size:1.55rem;margin:.7rem 0}p{color:#475569}
button{background:#0f766e;color:white;border:0;font:inherit;font-weight:600;border-radius:.8rem;padding:.8rem 1.2rem;width:100%}
</style></head><body><main><strong>School portal</strong>
<h1>Connection needed</h1>
<p>We couldn’t reach the school portal. Check your internet connection and try again. School records are only available online.</p>
<button type="button">Try again</button>
</main><script>
function retry(){ location.reload() }
document.querySelector("button").addEventListener("click",retry)
window.addEventListener("online",retry,{once:true})
</script></body></html>`;

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate" || request.destination !== "document") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /^\/(api|assets|icons)(\/|$)/i.test(url.pathname)) return;
  // Keep real HTTP responses, including authorization failures and redirects, intact.
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(offline, {
          status: 503,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy":
              "default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-lU2F0J27hOVn8SXjNwpfj4WitYfYZkKpnAQzX7FMYzA='; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
          },
        }),
    ),
  );
});
