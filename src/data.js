// src/data.js
// Live Firestore listeners shared by the dashboard. The Dashboard shell opens
// each one once and passes the rows down, so the header's mail tray and the
// long boxes read the same data.

import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { auth, db } from "./firebase";

// Rows of a collection ordered by createdAt.
// rows: null while loading, [] on error. error: true if the listener failed,
// so the page can say so instead of showing an empty state.
export function useCollection(name, dir = "asc") {
  const [state, setState] = useState({ rows: null, error: false });
  useEffect(() => {
    const q = query(collection(db, name), orderBy("createdAt", dir));
    return onSnapshot(q,
      snap => setState({ rows: snap.docs.map(d => ({ id: d.id, ...d.data() })), error: false }),
      err  => { console.error(`${name} listener error:`, err); setState({ rows: [], error: true }); });
  }, [name, dir]);
  return state;
}

// A letter is unread until the owner marks it read, archives it, or accepts
// a draft from it.
export const isUnread = (letter) => letter.status === "new";

// One client's panels (tasks), live. rows: null while loading.
// Keyed by client so a switch never shows the previous client's panels,
// not even for one frame.
export function usePanels(clientId) {
  const [state, setState] = useState({ clientId: null, rows: null, error: false });
  useEffect(() => {
    if (!clientId) return;
    return onSnapshot(
      query(collection(db, "panels"), where("clientId", "==", clientId)),
      snap => setState({ clientId, rows: snap.docs.map(d => ({ id: d.id, ...d.data() })), error: false }),
      err  => { console.error("panels listener error:", err); setState({ clientId, rows: null, error: true }); },
    );
  }, [clientId]);
  return state.clientId === clientId ? state : { rows: null, error: false };
}

// A panel's notes log, newest date first. rows: null while loading.
export function useNotes(panelId) {
  const [state, setState] = useState({ panelId: null, rows: null, error: false });
  useEffect(() => {
    if (!panelId) return;
    return onSnapshot(
      query(collection(db, "panels", panelId, "notes"), orderBy("date", "desc")),
      snap => {
        const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        // Same day: latest entered first. A note still saving has no createdAt yet.
        rows.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt?.toMillis?.() ?? 9e15) - (a.createdAt?.toMillis?.() ?? 9e15));
        setState({ panelId, rows, error: false });
      },
      err => { console.error("notes listener error:", err); setState({ panelId, rows: null, error: true }); },
    );
  }, [panelId]);
  return state.panelId === panelId ? state : { rows: null, error: false };
}

// Every client's panels, live, for the pull list. rows: null while loading.
export function useAllPanels() {
  const [state, setState] = useState({ rows: null, error: false });
  useEffect(() => onSnapshot(collection(db, "panels"),
    snap => setState({ rows: snap.docs.map(d => ({ id: d.id, ...d.data() })), error: false }),
    err  => { console.error("all panels listener error:", err); setState({ rows: null, error: true }); },
  ), []);
  return state;
}

// One saved AI summary (summaries/{id}), live.
// data: undefined while loading, null when there's none yet.
export function useSummary(id) {
  const [state, setState] = useState({ id: null, data: undefined, error: false });
  useEffect(() => {
    if (!id) return;
    return onSnapshot(doc(db, "summaries", id),
      snap => setState({ id, data: snap.exists() ? snap.data() : null, error: false }),
      err  => { console.error("summary listener error:", err); setState({ id, data: null, error: true }); },
    );
  }, [id]);
  return state.id === id ? state : { data: undefined, error: false };
}

// The owner's AI helper (api/assist.js). Throws an Error whose message is
// the server's error code.
export async function assist(body) {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch("/api/assist", {
    method:  "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body:    JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `http_${res.status}`);
  return data;
}

// ── Signed links to letter attachments ────────────────────────
// /api/files hands out read links that last an hour. They're cached here
// for 50 minutes, shared by every screen, and fetched in one call per batch.
const fileUrls = new Map(); // path -> { url, until }
const FILE_URL_MS = 50 * 60 * 1000;
const freshUrl = (path) => {
  const hit = fileUrls.get(path);
  return hit && hit.until > Date.now() ? hit.url : null;
};

async function fetchFileUrls(files) {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch("/api/files", {
    method:  "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body:    JSON.stringify({ files }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `http_${res.status}`);
  const until = Date.now() + FILE_URL_MS;
  for (const [path, url] of Object.entries(data.urls || {})) fileUrls.set(path, { url, until });
}

// files: [{ path, name }]. Returns { urlFor(path), failed }: urlFor gives a
// link or null while it loads; failed is true if the links couldn't load.
export function useFileUrls(files) {
  const want = files.filter(f => f?.path);
  const key  = want.map(f => f.path).sort().join("|");
  const [state, setState] = useState({ key: null, n: 0, failed: false });
  useEffect(() => {
    if (!key) return;
    const missing = want.filter(f => !freshUrl(f.path));
    if (!missing.length) return;
    let alive = true;
    const batches = [];
    for (let i = 0; i < missing.length; i += 100) batches.push(missing.slice(i, i + 100).map(f => ({ path: f.path, name: f.name || "" })));
    Promise.all(batches.map(fetchFileUrls))
      .then(() => alive && setState(s => ({ key, n: s.n + 1, failed: false })))
      .catch(err => { console.error("file links failed:", err); if (alive) setState(s => ({ key, n: s.n, failed: true })); });
    return () => { alive = false; };
    // `want` is described by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { urlFor: freshUrl, failed: state.key === key && state.failed };
}
