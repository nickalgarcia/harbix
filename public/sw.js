// public/sw.js
// Service worker for push alerts (and the unread badge they carry), and
// nothing else: it doesn't cache or touch any requests. Registered by
// src/push.js when the owner turns alerts on, so clients never get it. The
// messages come from api/_lib/push.js.

// How long an open dashboard has to answer once it's been brought forward.
// No rush: the window is already showing by then.
const ACK_MS = 2000;

// Take over from an older version right away, including tabs that were
// already open, so a clicked alert can load a letter in them (navigate()
// only works on tabs this worker controls). It handles no requests, so
// taking over changes nothing else.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data?.json() || {}; } catch { /* show the fallback below */ }
  // Always show something: browsers revoke push from sites that stay silent.
  const shown = self.registration.showNotification(data.title || "New mail in Phaseline", {
    body:  data.body || "",
    tag:   data.tag,
    icon:  "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    data:  { url: data.url || "/", clientId: data.clientId, letterId: data.letterId },
  });
  // The unread count on the installed app's icon (Home Screen or Dock),
  // where the browser supports it. The test alert carries no count.
  event.waitUntil(Promise.all([shown, setBadge(data.badge)]));
});

async function setBadge(count) {
  if (typeof count !== "number" || !("setAppBadge" in self.navigator)) return;
  try {
    if (count > 0) await self.navigator.setAppBadge(count);
    else await self.navigator.clearAppBadge();
  } catch { /* not allowed here: no badge */ }
}

// Hands the letter to an open dashboard. true once the dashboard answers; a
// tab that's signed out or still loading never does.
function handOver(client, data) {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => resolve(false), ACK_MS);
    port1.onmessage = () => { clearTimeout(timer); resolve(true); };
    client.postMessage({ type: "alert-click", clientId: data.clientId, letterId: data.letterId }, [port2]);
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))
      .filter(c => !new URL(c.url).pathname.startsWith("/c/")); // not a client's page
    const tab = open.find(c => c.visibilityState === "visible") || open[0];
    const url = data.url || "/";
    // Bring a window forward first, straight from the click: browsers only
    // allow focus() or openWindow() for a moment after it (about a second in
    // Firefox), so nothing may be awaited before this.
    if (!tab) return self.clients.openWindow(url);
    try {
      await tab.focus();
    } catch {
      return self.clients.openWindow(url);
    }
    // Then hand over the letter. An open dashboard opens it itself, asking
    // first if there's unsaved work.
    if (await handOver(tab, data)) return;
    // Not a dashboard that's listening (signed out, or still loading): load
    // the letter's page there instead.
    try {
      await tab.navigate(url);
    } catch (e) {
      console.warn("Couldn't open the letter in that tab:", e);
    }
  })());
});
