// src/data.js
// Live Firestore listeners shared by the dashboard. The Dashboard shell opens
// each one once and passes the rows down, so the header's mail tray and the
// long boxes read the same data.

import { useEffect, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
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
