// src/Dashboard.jsx
// The owner's dashboard shell: header with the New mail tray, and the long
// boxes (clients) as the one main view. Each client's letters live inside
// their box; the tray catches new ones from every client.

import { useMemo, useState } from "react";
import { B, FONT, PhaselineLogo, Avatar } from "./theme";
import { useCollection, isUnread } from "./data";
import LongBoxes from "./LongBoxes";
import MailTray from "./MailTray";

export default function Dashboard({ owner, onLogout }) {
  const { rows: clients,  error: clientsError }  = useCollection("clients");
  const { rows: projects, error: projectsError } = useCollection("projects");
  const { rows: letters,  error: lettersError }  = useCollection("submissions", "desc");

  // Unread letters whose client still exists, newest first (null while
  // loading). The tray and the box badges both count from this, so they agree.
  const unread = useMemo(() => {
    if (letters === null || clients === null) return null;
    const ids = new Set(clients.map(c => c.id));
    return letters.filter(l => isUnread(l) && ids.has(l.clientId));
  }, [letters, clients]);
  const unreadByClient = useMemo(() => {
    const counts = {};
    for (const l of unread || []) counts[l.clientId] = (counts[l.clientId] || 0) + 1;
    return counts;
  }, [unread]);

  // The box to open on landing or from the logo: the first active client
  // with new mail, else the first client.
  const landingId = () =>
    ((clients || []).find(c => c.active !== false && unreadByClient[c.id]) || clients?.[0])?.id ?? null;

  const [selectedId, setSelectedId] = useState(null);
  // Choose the landing box once, as soon as clients and letters are both in.
  // After that the open box only changes when the owner picks one, so marking
  // mail read never moves the page. Set during render, not in an effect, so
  // the first box drawn is already the right one.
  const [landed, setLanded] = useState(false);
  if (!landed && unread !== null) {
    setLanded(true);
    setSelectedId(landingId());
  }
  // A letter opened from the tray. `n` changes on every click, so opening the
  // same letter twice still scrolls to it.
  const [focus, setFocus] = useState({ id: null, n: 0 });

  const openLetter = (clientId, letterId) => {
    setSelectedId(clientId);
    setFocus(f => ({ id: letterId, n: f.n + 1 }));
  };
  const selectClient = (id) => { setSelectedId(id); setFocus(f => ({ id: null, n: f.n })); };

  return (
    <div style={{ minHeight: "100vh", background: B.offWhite, color: B.text, fontFamily: FONT.body }}>
      <header style={{ background: B.text, padding: "0 16px" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", minHeight: 60, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <button type="button" onClick={() => selectClient(landingId())} aria-label="Phaseline home"
            style={{ background: "none", border: 0, padding: 0, minHeight: 44, cursor: "pointer" }}>
            <PhaselineLogo dark size="sm" />
          </button>
          {/* marginLeft auto keeps this group on the right when the header
              wraps on a phone, so the tray opens inside the screen. */}
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto" }}>
            <MailTray letters={unread} clients={clients} error={lettersError} onOpen={openLetter} />
            <button type="button" onClick={onLogout} style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: 0, cursor: "pointer", minHeight: 44, padding: "0 8px", color: "rgba(255,255,255,0.75)", fontFamily: FONT.body, fontSize: 13 }}>
              {owner?.photo
                ? <img src={owner.photo} alt="" style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover" }} />
                : <Avatar initials={owner?.avatar || "NG"} size={28} color={B.accent} />}
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "28px 20px 64px" }}>
        <LongBoxes clients={clients} projects={projects} letters={letters} unreadByClient={unreadByClient}
          boxesError={clientsError || projectsError} lettersError={lettersError}
          selectedId={selectedId} onSelect={selectClient} focus={focus} />
      </main>

      <footer style={{ textAlign: "center", padding: "0 0 28px", fontFamily: FONT.lettering, fontWeight: 700, fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: B.muted }}>
        Printed on Floor 88
      </footer>
    </div>
  );
}
