// src/theme.jsx
// Phaseline design tokens: single source of truth for colors, buttons,
// inputs and the logo. Collector's-edition look: white and ink chrome,
// hunter green as the brand accent, Brick only for urgency. Color otherwise
// lives on each client's issue covers.

// ── Brand palette ─────────────────────────────────────────────
export const B = {
  accent:      "#355E3B",   // hunter green, white text passes AA
  accentHov:   "#284A2D",
  accentLight: "#E7F0E8",
  accentBright:"#7FB08A",   // hunter green lifted for dark surfaces
  navy:        "#15130F",   // ink chrome
  navyDark:    "#0B0A08",
  deep:        "#15130F",
  white:       "#FFFFFF",
  offWhite:    "#FAFAF7",   // backing-board white
  cream:       "#F1EFE9",
  border:      "#DEDBD3",
  muted:       "#8A867D",
  text:        "#15130F",
  textSub:     "#6B675F",
  green:       "#10B981",
  greenBg:     "#D1FAE5",
  greenText:   "#065F46",
  blue:        "#3B82F6",
  blueBg:      "#DBEAFE",
  blueText:    "#1E40AF",
  red:         "#B8432F",   // Brick: the one interface color for urgency
  redBg:       "#F6E3DF",
  redText:     "#8C3122",
  streetlight: "#E8B04A",   // urgency in the Noir variant
  newsprint:   "#EFEBE3",
  amber:       "#E0A21B",
  amberBg:     "#FEF3C7",
  amberText:   "#92400E",
};

// ── Type ──────────────────────────────────────────────────────
// Headings: Bowlby One SC. Body: Bricolage Grotesque. Lettering (captions,
// labels, dates, editor's notes): Barlow Condensed, always uppercase.
export const FONT = {
  display:  "'Bowlby One SC','Bricolage Grotesque',sans-serif",
  body:     "'Bricolage Grotesque',system-ui,sans-serif",
  lettering:"'Barlow Condensed','Bricolage Grotesque',sans-serif",
};

// ── Button tokens ─────────────────────────────────────────────
export const BTN = {
  accentSolid: { background:B.accent, color:B.white, border:"none", borderRadius:10, padding:"10px 20px", fontSize:14, fontWeight:700, cursor:"pointer", fontFamily:"'Bricolage Grotesque',system-ui,sans-serif", display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6 },
  ghost:       { background:B.white, color:B.textSub, border:`1.5px solid ${B.border}`, borderRadius:10, padding:"10px 20px", fontSize:14, fontWeight:600, cursor:"pointer", fontFamily:"'Bricolage Grotesque',system-ui,sans-serif", display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6 },
};

// ── Input style factory ───────────────────────────────────────
export const INP = (err) => ({
  width:"100%", padding:"12px 14px", borderRadius:10,
  border:`1.5px solid ${err?B.red:B.border}`,
  fontSize:14, color:B.text, outline:"none",
  boxSizing:"border-box", background:B.white,
  fontFamily:"'Bricolage Grotesque',system-ui,sans-serif",
  WebkitAppearance:"none",
});

// ── Logo ──────────────────────────────────────────────────────
// A "P" caught mid-teleport: solid stroke plus a dashed afterimage.
// The masthead uses Bowlby One SC, like a comic cover.
export function PhaselineLogo({ dark=false, size="md", sub }) {
  const sz = { sm:15, md:18, lg:26 }[size];
  const glow = dark ? B.accentBright : B.accent;
  return (
    <div style={{ display:"flex", alignItems:"center", gap:7 }}>
      <svg width={sz+7} height={sz+7} viewBox="0 0 40 40" fill="none" aria-hidden="true" style={{ flexShrink:0, display:"block" }}>
        <path d="M10 33 L10 8 L22 8 Q30 8 30 15 Q30 22 22 22 L16 22" stroke={glow} strokeWidth="3.6" strokeLinecap="square" />
        <path d="M16 33 L16 27" stroke={glow} strokeWidth="3.6" strokeDasharray="2 3" opacity="0.6" />
        <path d="M5 12 L5 29" stroke={glow} strokeWidth="2" strokeDasharray="1 4" opacity="0.4" />
      </svg>
      <span style={{ fontSize:sz, fontWeight:400, color:dark?B.white:B.text, letterSpacing:"0.02em", textTransform:"uppercase", fontFamily:FONT.display, lineHeight:1 }}>
        Phaseline
        {sub && <span style={{ fontWeight:500, fontSize:Math.max(11,sz-4), color:dark?"rgba(255,255,255,0.45)":B.muted, marginLeft:6, letterSpacing:"0", textTransform:"none" }}>{sub}</span>}
      </span>
    </div>
  );
}

// ── Shared UI atoms ───────────────────────────────────────────
export function Chip({ icon, children }) {
  return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:4, fontSize:11, color:B.textSub, background:B.cream, padding:"3px 9px", borderRadius:6, border:`1px solid ${B.border}`, whiteSpace:"nowrap" }}>
      {icon}<span>{children}</span>
    </span>
  );
}

export function Avatar({ initials, size=32, color=B.navy }) {
  return (
    <div style={{ width:size, height:size, borderRadius:"50%", background:color, color:B.white, display:"flex", alignItems:"center", justifyContent:"center", fontSize:size*0.35, fontWeight:800, flexShrink:0, fontFamily:"'Bricolage Grotesque',sans-serif" }}>
      {initials}
    </div>
  );
}

// ── Generic pill badge ────────────────────────────────────────
// Pass { label, bg, text, dot } — used for status, priority, department.
export function Pill({ label, bg, text, dot }) {
  return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"3px 10px", borderRadius:20, fontSize:11, fontWeight:700, letterSpacing:"0.03em", background:bg, color:text, whiteSpace:"nowrap" }}>
      {dot && <span style={{ width:6, height:6, borderRadius:"50%", background:dot, flexShrink:0 }} />}
      {label}
    </span>
  );
}
