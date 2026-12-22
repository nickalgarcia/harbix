// api/_lib/clientLink.js
// Resolve a client's private link token to the client record (Admin SDK).
// Returns null for malformed tokens, unknown tokens and archived clients.

const TOKEN_RE = /^[A-Za-z0-9_-]{20,64}$/;

export async function findClientByToken(db, token) {
  if (typeof token !== "string" || !TOKEN_RE.test(token)) return null;
  const snap = await db.collection("clients").where("linkToken", "==", token).limit(1).get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  const client = { id: doc.id, ...doc.data() };
  if (client.active === false) return null;
  return client;
}

export async function projectsForClient(db, clientId) {
  const snap = await db.collection("projects").where("clientId", "==", clientId).get();
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.issueNo || 0) - (b.issueNo || 0));
}

// A project's page list as the client may see it: id and name, nothing else.
export function pagesForClient(project) {
  return (Array.isArray(project.pages) ? project.pages : [])
    .filter(pg => typeof pg?.id === "string" && typeof pg?.name === "string" && pg.name.trim())
    .slice(0, 50)
    .map(pg => ({ id: pg.id, name: pg.name.trim().slice(0, 80) }));
}

// Whether a client sees a panel on their page. Panels made from one of the
// client's own letters show by default; panels the owner adds by hand stay
// hidden. Either way, the owner's "Show to client" switch decides once it's
// been used (visibilitySetAt is stamped then). Keep in step with
// shownToClient in src/catalog.js.
export function shownToClient(panel) {
  if (panel.visibilitySetAt) return panel.visibleToClient === true;
  return panel.visibleToClient === true || !!panel.sourceLetterId;
}

const iso = (t) => (t?.toDate ? t.toDate().toISOString() : null);

// What a panel waiting on the client asks for, if it is: on hold, the
// owner switched "Waiting on client" on (waitingSince) and wrote the ask.
// The ask text is written for the client; it shows even when the panel
// itself is hidden (its title then stays hidden).
export function waitingAsk(panel) {
  if (panel.status !== "blocked" || !panel.waitingSince) return "";
  return typeof panel.waitingOn === "string" ? panel.waitingOn.trim().slice(0, 300) : "";
}

// What the client's status list needs, and nothing more: no notes, no
// descriptions, no urgency or type, no internal ids beyond the item's own.
//   items:    panels the client can see, with a client-facing status
//   received: their own letters Nick hasn't turned into visible items yet
//             and is still looking at (unread, or drafts waiting)
//   needs:    what Nick is waiting on from them ("We need from you")
export async function statusForClient(db, clientId) {
  const [panelSnap, letterSnap] = await Promise.all([
    db.collection("panels").where("clientId", "==", clientId).get(),
    db.collection("submissions").where("clientId", "==", clientId).get(),
  ]);
  const letters = new Map(letterSnap.docs.map(d => [d.id, d.data()]));
  const all     = panelSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const panels  = all.filter(shownToClient);

  const items = panels.map(p => ({
    id:          p.id,
    title:       String(p.title || "").slice(0, 120),
    status:      ["todo", "doing", "blocked", "done"].includes(p.status) ? p.status : "todo",
    projectId:   typeof p.projectId === "string" ? p.projectId : null,
    requestedAt: iso(letters.get(p.sourceLetterId)?.createdAt) || iso(p.createdAt),
    // When it was finished. Panels marked done before doneAt existed fall
    // back to their last update.
    doneAt:      p.status === "done" ? iso(p.doneAt) || iso(p.updatedAt) || iso(p.createdAt) : null,
  }));

  const covered = new Set(panels.map(p => p.sourceLetterId).filter(Boolean));
  const received = letterSnap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(l => !covered.has(l.id) && l.status !== "archived")
    .filter(l => l.status === "new" || l.ai?.status === "pending" || (l.ai?.drafts || []).some(x => x.state === "pending"))
    .map(l => ({
      id:        l.id,
      message:   String(l.message || "").slice(0, 280),
      projectId: typeof l.projectId === "string" ? l.projectId : null,
      createdAt: iso(l.createdAt),
    }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const needs = all
    .filter(p => waitingAsk(p))
    .map(p => ({
      id:        p.id,
      ask:       waitingAsk(p),
      title:     shownToClient(p) ? String(p.title || "").slice(0, 120) : null,
      projectId: typeof p.projectId === "string" ? p.projectId : null,
      since:     iso(p.waitingSince),
    }))
    .sort((a, b) => String(a.since).localeCompare(String(b.since)));

  return { items, received, needs };
}
