// src/Dashboard.jsx
// The owner's dashboard shell: header, navigation, and the current view.
// Letters is home; Long boxes holds clients and projects.

import { useState } from "react";
import { B, FONT, PhaselineLogo, Avatar } from "./theme";
import Letters from "./Letters";
import LongBoxes from "./LongBoxes";

const NAV = [
  { key: "letters",   label: "Letters" },
  { key: "longboxes", label: "Long boxes" },
];

export default function Dashboard({ owner, onLogout }) {
  const [view, setView] = useState("letters");

  return (
    <div style={{ minHeight: "100vh", background: B.offWhite, color: B.text, fontFamily: FONT.body }}>
      <header style={{ background: B.text, padding: "0 16px" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", minHeight: 60, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
            <PhaselineLogo dark size="sm" />
            <nav aria-label="Main" style={{ display: "flex", gap: 4 }}>
              {NAV.map(n => (
                <button key={n.key} type="button" onClick={() => setView(n.key)} aria-current={view === n.key ? "page" : undefined}
                  style={{ minHeight: 44, padding: "0 12px", border: 0, background: "none", cursor: "pointer", color: view === n.key ? B.white : "rgba(255,255,255,0.65)",
                    fontFamily: FONT.lettering, fontWeight: 700, fontSize: 15, letterSpacing: "0.08em", textTransform: "uppercase",
                    borderBottom: `3px solid ${view === n.key ? B.accentBright : "transparent"}` }}>{n.label}</button>
              ))}
            </nav>
          </div>
          <button type="button" onClick={onLogout} style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: 0, cursor: "pointer", minHeight: 44, color: "rgba(255,255,255,0.75)", fontFamily: FONT.body, fontSize: 13 }}>
            {owner?.photo
              ? <img src={owner.photo} alt="" style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover" }} />
              : <Avatar initials={owner?.avatar || "NG"} size={28} color={B.accent} />}
            Sign out
          </button>
        </div>
      </header>

      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "28px 20px 64px" }}>
        {view === "letters"   && <Letters onOpenLongBoxes={() => setView("longboxes")} />}
        {view === "longboxes" && <LongBoxes />}
      </main>

      <footer style={{ textAlign: "center", padding: "0 0 28px", fontFamily: FONT.lettering, fontWeight: 700, fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: B.muted }}>
        Printed on Floor 88
      </footer>
    </div>
  );
}
