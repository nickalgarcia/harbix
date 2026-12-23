// src/Dashboard.jsx
// The owner's dashboard shell: header with Paste anything and the New mail
// tray, then either home (the pull list and every long box, at "/") or one
// client's long box. Which client (and tab) is open lives in the URL; the
// tray catches new letters from every client. N opens Paste anything.

import { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardPaste } from "lucide-react";
import { B, FONT, PhaselineLogo, Avatar } from "./theme";
import { useCollection, isUnread } from "./data";
import { canLeave, useRoute } from "./route";
import { onAlertClick, usePushAlerts, setBadge } from "./push";
import LongBoxes from "./LongBoxes";
import PullList from "./PullList";
import PasteAnything from "./PasteAnything";
import MailTray from "./MailTray";

// N opens Paste anything, unless you're typing, holding a modifier, or a
// dialog (a drawer, this one) is already open.
function isTyping(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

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

  // The open client lives in the URL (/box/<id>/<tab>), so a refresh or a
  // saved link opens the same one. "/" is home: the pull list.
  const [route, go] = useRoute();

  const [pasting, setPasting] = useState(false);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "n" && e.key !== "N") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTyping(e.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      setPasting(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // A letter opened from the tray, a panel or a push alert (whose link names
  // it in the URL). `n` changes on every click, so opening the same letter
  // twice still scrolls to it.
  const [focus, setFocus] = useState({ id: route.letter, n: 0 });
  // Leaving the Letters tab (a tab click or Back) lets go of the letter, so
  // coming back later doesn't jump to it again. Set during render so the
  // Letters tab never mounts with a stale focus.
  if (route.tab !== "letters" && focus.id) setFocus(f => ({ id: null, n: f.n }));

  const openLetter = useCallback((clientId, letterId) => {
    go({ clientId, tab: "letters", issue: null, panel: null });
    setFocus(f => ({ id: letterId, n: f.n + 1 }));
  }, [go]);
  const selectClient = (id) => { go({ clientId: id }); setFocus(f => ({ id: null, n: f.n })); };

  // Push alerts on this device, and what happens when one is clicked while
  // Phaseline is already open.
  const alerts = usePushAlerts();
  // The app icon's badge follows New mail while Phaseline is open.
  const unreadCount = unread?.length ?? null;
  useEffect(() => { if (unreadCount !== null) setBadge(unreadCount); }, [unreadCount]);
  useEffect(() => onAlertClick(({ clientId, letterId }) => {
    if (canLeave({ clientId, tab: "letters", issue: null, panel: null })) openLetter(clientId, letterId);
  }), [openLetter]);

  return (
    <div style={{ minHeight: "100vh", background: B.offWhite, color: B.text, fontFamily: FONT.body }}>
      <header style={{ position: "relative", background: B.text, padding: "0 var(--pl-gutter)" }}>
        <div style={{ minHeight: 60, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <button type="button" onClick={() => go({ clientId: null })} aria-label="Phaseline home: pull list"
            style={{ background: "none", border: 0, padding: 0, minHeight: 44, cursor: "pointer" }}>
            <PhaselineLogo dark size="sm" />
          </button>
          {/* marginLeft auto keeps this group on the right when the header
              wraps on a phone, so the tray opens inside the screen. */}
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto" }}>
            <button type="button" onClick={() => setPasting(true)} aria-keyshortcuts="N" title="Paste an email, text or call notes (N)"
              style={{ minHeight: 44, padding: "0 12px", border: 0, background: pasting ? "rgba(255,255,255,0.1)" : "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 8,
                color: B.white, fontFamily: FONT.lettering, fontWeight: 700, fontSize: 15, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              <ClipboardPaste size={17} aria-hidden="true" />
              Paste
              <kbd aria-hidden="true" style={{ minWidth: 20, height: 20, padding: "0 5px", border: "1.5px solid rgba(255,255,255,0.5)", borderRadius: 3, fontFamily: FONT.body, fontSize: 11, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,0.8)" }}>N</kbd>
            </button>
            <MailTray letters={unread} clients={clients} error={lettersError} onOpen={openLetter} alerts={alerts} />
            <button type="button" onClick={onLogout} style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: 0, cursor: "pointer", minHeight: 44, padding: "0 8px", color: "rgba(255,255,255,0.75)", fontFamily: FONT.body, fontSize: 13 }}>
              {owner?.photo
                ? <img src={owner.photo} alt="" style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover" }} />
                : <Avatar initials={owner?.avatar || "NG"} size={28} color={B.accent} />}
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main style={{ padding: "0 var(--pl-gutter) 64px" }}>
        {route.clientId ? (
          <LongBoxes clients={clients} projects={projects} letters={letters} unreadByClient={unreadByClient}
            boxesError={clientsError || projectsError} lettersError={lettersError}
            route={route} go={go} onSelect={selectClient} onOpenLetter={openLetter} focus={focus} />
        ) : (
          <PullList clients={clients} projects={projects} unreadByClient={unreadByClient} error={clientsError || projectsError}
            onSelect={selectClient} onOpenPanel={(clientId, panel) => go({ clientId, tab: "panels", issue: null, panel })} />
        )}
      </main>

      {pasting && (
        <PasteAnything clients={clients} projects={projects} defaultClientId={route.clientId}
          onClose={() => setPasting(false)}
          onSaved={(clientId, panel) => { setPasting(false); go({ clientId, tab: "panels", issue: null, panel }); }} />
      )}

      <footer style={{ textAlign: "center", padding: "0 0 28px", fontFamily: FONT.lettering, fontWeight: 700, fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: B.muted }}>
        Printed on Floor 88
      </footer>
    </div>
  );
}
