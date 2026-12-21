// src/SectionHead.jsx
// A heading that pairs the comic name with a plain one, so the theme stays
// and nobody has to guess: "Long boxes · Clients", "Letters page · Client updates".

import { B, FONT } from "./theme";
import { h2, label } from "./ui";

export default function SectionHead({ as: Tag = "h3", title, plain, size = 22, children, rule = false }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap",
      ...(rule ? { borderBottom: `3px solid ${B.text}`, paddingBottom: 10 } : {}) }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <Tag style={{ ...h2, fontSize: size }}>{title}</Tag>
        {plain && <span style={{ ...label, fontFamily: FONT.lettering, fontSize: Math.max(12, Math.round(size * 0.42)) }}>· {plain}</span>}
      </div>
      {children && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>{children}</div>}
    </div>
  );
}
