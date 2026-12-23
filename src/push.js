// src/push.js
// Push alerts for this browser: turning them on and off, whether they show
// the client's words, hearing about a clicked alert, and the unread badge on
// the installed app's icon. The server side is api/push.js; public/sw.js
// shows the alert.

import { useCallback, useEffect, useState } from "react";
import { auth } from "./firebase";

const SAVED_KEY   = "pl-push-saved";   // when this device was last saved on the server
const PREVIEW_KEY = "pl-push-preview"; // "off": alerts here don't show the client's words
const DAY_MS    = 24 * 3600_000;

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// iPadOS says it's a Mac, but no Mac has a touch screen.
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

// "Chrome on Mac", to tell devices apart in the logs.
function deviceLabel() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) || isIOS() ? "Safari" : "Browser";
  const device  = isIOS() ? "iPhone or iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "a computer";
  return `${browser} on ${device}`;
}

// Throws an Error whose message is the server's error code.
async function api(body) {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch("/api/push", {
    method:  body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body:    body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `http_${res.status}`);
  return data;
}

async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) || null;
}

function keyBytes(key) {
  const b64 = key.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}

// Whether this browser's subscription was made with the server's current
// key. After the VAPID keys change, the old subscription still looks fine
// here, but the push service refuses every alert sent to it.
function sameKey(sub, key) {
  const have = sub.options?.applicationServerKey;
  if (!have) return true; // this browser doesn't say; assume it's fine
  const a = new Uint8Array(have);
  const b = keyBytes(key);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

// Subscribes this browser and saves it on the server. If saving fails it
// unsubscribes again, so "on" always means alerts can really arrive.
// key: the server's public key, if it's already been fetched.
async function subscribe(key) {
  key ??= (await api()).key;
  await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready;
  // Start clean: a subscription made with an older key can't be reused.
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  try {
    await save(sub);
  } catch (e) {
    await sub.unsubscribe();
    throw e;
  }
}

const previewOn = () => localStorage.getItem(PREVIEW_KEY) !== "off";

async function save(sub) {
  await api({ action: "on", subscription: sub.toJSON(), label: deviceLabel(), preview: previewOn() });
  localStorage.setItem(SAVED_KEY, String(Date.now()));
}

// Turns alerts off on this device. Never throws: once the browser has
// unsubscribed nothing can arrive, and the server drops the device the next
// time it tries to reach it.
export async function turnOffPush() {
  if (!supported()) return;
  try {
    localStorage.removeItem(SAVED_KEY);
    const sub = await currentSubscription();
    if (!sub) return;
    await sub.unsubscribe();
    await Promise.race([api({ action: "off", endpoint: sub.endpoint }), new Promise(r => setTimeout(r, 3000))]);
  } catch (e) {
    console.error("Turning alerts off failed:", e);
  }
}

// Where this device stands: "on", "off", "blocked" (in the browser's
// settings), "install" (an iPhone needs the Home Screen app) or "unsupported".
async function readStatus() {
  if (!supported()) return isIOS() ? "install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  const sub   = await currentSubscription();
  const saved = Number(localStorage.getItem(SAVED_KEY)) || 0;
  if (!saved) return "off";
  // The browser can replace or drop a subscription on its own. Subscribe
  // again if it's gone, or if it was made with keys the server no longer
  // uses, and save it again once a day in case it changed.
  if (!sub) { await subscribe(); return "on"; }
  const { key } = await api();
  if (!sameKey(sub, key)) await subscribe(key);
  else if (Date.now() - saved > DAY_MS) await save(sub);
  return "on";
}

const ERRORS = {
  push_off:    "Alerts aren't set up on the server yet. Add the two VAPID keys in Vercel, then redeploy.",
  device_gone: "This device lost its connection. Turn alerts on again.",
  push_failed: "The test didn't go out. The Vercel logs say why.",
};

// { status, busy, note, preview, turnOn, turnOff, test, setPreview }.
// status is null while checking. note: { text, bad } after an action.
// preview: whether alerts on this device show the client's words.
export function usePushAlerts() {
  const [status, setStatus] = useState(null);
  const [busy, setBusy]     = useState(false);
  const [note, setNote]     = useState(null);
  const [preview, setPrev]  = useState(previewOn);

  useEffect(() => {
    let alive = true;
    readStatus()
      .then(s => alive && setStatus(s))
      .catch(e => { console.error("Checking alerts failed:", e); if (alive) setStatus("off"); });
    return () => { alive = false; };
  }, []);

  const run = useCallback(async (fn) => {
    setBusy(true); setNote(null);
    try {
      await fn();
    } catch (e) {
      console.error("Alerts:", e);
      if (e.message === "device_gone") { await turnOffPush(); setStatus("off"); }
      setNote({ text: ERRORS[e.message] || "That didn't work. Try again.", bad: true });
    }
    setBusy(false);
  }, []);

  const turnOn = () => run(async () => {
    // First, straight from the click: Safari only asks then.
    const permission = await Notification.requestPermission();
    if (permission !== "granted") { setStatus(permission === "denied" ? "blocked" : "off"); return; }
    await subscribe();
    setStatus("on");
  });
  const turnOff = () => run(async () => { await turnOffPush(); setStatus("off"); });
  const test = () => run(async () => {
    const sub = await currentSubscription();
    if (!sub) throw new Error("device_gone");
    await api({ action: "test", endpoint: sub.endpoint });
    setNote({ text: "Test sent. If nothing shows up, check that your system settings allow notifications for this browser." });
  });

  // Saved on the server with this device, so the next alert follows it.
  // The box changes at once and goes back if saving fails.
  const setPreview = (on) => run(async () => {
    const before = previewOn();
    setPrev(on);
    localStorage.setItem(PREVIEW_KEY, on ? "on" : "off");
    try {
      const sub = await currentSubscription();
      if (!sub) throw new Error("device_gone");
      await save(sub);
    } catch (e) {
      setPrev(before);
      localStorage.setItem(PREVIEW_KEY, before ? "on" : "off");
      throw e;
    }
  });

  return { status, busy, note, preview, turnOn, turnOff, test, setPreview };
}

// The unread count on the installed app's icon (Home Screen or Dock), where
// the browser supports it; 0 clears it. Alerts set it too (public/sw.js).
export function setBadge(count) {
  if (!("setAppBadge" in navigator)) return;
  const p = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge();
  p.catch(() => { /* not allowed here (e.g. no notification permission): no badge */ });
}

// Calls fn({ clientId, letterId }) when an alert is clicked while the
// dashboard is open. Returns a cleanup function.
export function onAlertClick(fn) {
  if (!supported()) return undefined;
  let waiting = null;
  const stopWaiting = () => { if (waiting) document.removeEventListener("visibilitychange", waiting); waiting = null; };
  const onMessage = (e) => {
    if (e.data?.type !== "alert-click") return;
    e.ports[0]?.postMessage("ok"); // sw.js then brings this tab forward
    stopWaiting();
    if (!e.data.letterId) return; // the test alert has no letter
    // Wait until the tab is showing: fn may have to ask about unsaved work.
    if (document.visibilityState === "visible") { fn(e.data); return; }
    waiting = () => { if (document.visibilityState === "visible") { stopWaiting(); fn(e.data); } };
    document.addEventListener("visibilitychange", waiting);
  };
  navigator.serviceWorker.addEventListener("message", onMessage);
  return () => { stopWaiting(); navigator.serviceWorker.removeEventListener("message", onMessage); };
}
