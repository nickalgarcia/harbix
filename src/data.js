// src/data.js
// Live Firestore listeners shared by the dashboard. The Dashboard shell opens
// each one once and passes the rows down, so the header's mail tray and the
// long boxes read the same data.

import { useEffect, useState } from "react";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "./firebase";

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
