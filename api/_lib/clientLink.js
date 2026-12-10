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
