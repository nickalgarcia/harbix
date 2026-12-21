// src/Dashboard.jsx
// The owner's dashboard shell: header with the New mail tray, and one
// client's long box at a time. Which client (and tab) is open lives in the
// URL; the tray catches new letters from every client.

import { useEffect, useMemo, useState } from "react";
import { B, FONT, PhaselineLogo, Avatar } from "./theme";
import { useCollection, isUnread } from "./data";
import { useRoute } from "./route";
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
  // with new mail, else the first active client, else the first.
  // null until clients and letters are both in.
  const landing = useMemo(() => {
    if (unread === null || clients === null) return null;
    return (clients.find(c => c.active !== false && unreadByClient[c.id])
      || clients.find(c => c.active !== false) || clients[0])?.id ?? null;
  }, [clients, unread, unreadByClient]);

  // The open client lives in the URL (/box/<id>/<tab>), so a refresh or a
  // saved link opens the same one. At "/" pick the landing box once clients
  // and letters are both in, and put it in the URL without a history entry.
  const [route, go] = useRoute();
  useEffect(() => {
    if (!route.clientId && landing) go({ clientId: landing }, { replace: true });
  }, [route.clientId, landing, go]);

  // A letter opened from the tray or from a panel. `n` changes on every
  // click, so opening the same letter twice still scrolls to it.
  const [focus, setFocus] = useState({ id: null, n: 0 });
  // Leaving the Letters tab (a tab click or Back) lets go of the letter, so
  // coming back later doesn't jump to it again. Set during render so the
  // Letters tab never mounts with a stale focus.
  if (route.tab !== "letters" && focus.id) setFocus(f => ({ id: null, n: f.n }));

  const openLetter = (clientId, letterId) => {
    go({ clientId, tab: "letters", issue: null, panel: null });
    setFocus(f => ({ id: letterId, n: f.n + 1 }));
  };
  const selectClient = (id) => { go({ clientId: id }); setFocus(f => ({ id: null, n: f.n })); };

  return (
    <div style={{ minHeight: "100vh", background: B.offWhite, color: B.text, fontFamily: FONT.body }}>
      <header style={{ background: B.text, padding: "0 16px" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", minHeight: 60, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <button type="button" onClick={() => landing && go({ clientId: landing, tab: "panels", issue: null, panel: null })} aria-label="Phaseline home"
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

      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "0 20px 64px" }}>
        <LongBoxes clients={clients} projects={projects} letters={letters} unreadByClient={unreadByClient}
          boxesError={clientsError || projectsError} lettersError={lettersError}
          route={route} go={go} onSelect={selectClient} onOpenLetter={openLetter} focus={focus} />
      </main>

      <footer style={{ textAlign: "center", padding: "0 0 28px", fontFamily: FONT.lettering, fontWeight: 700, fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: B.muted }}>
        Printed on Floor 88
      </footer>
    </div>
  );
}
