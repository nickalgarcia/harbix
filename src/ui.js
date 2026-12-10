// src/ui.js
// Shared inline-style tokens for the Phaseline dashboard and client page.
import { B, FONT } from "./theme";

export const label  = { fontFamily: FONT.lettering, fontWeight: 700, fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: B.textSub };
export const h2     = { margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 26, color: B.text };
export const input  = { width: "100%", minHeight: 44, padding: "10px 12px", border: `1.5px solid ${B.border}`, borderRadius: 4, fontSize: 15, fontFamily: FONT.body, color: B.text, background: B.white, boxSizing: "border-box" };
export const btnInk = { minHeight: 44, padding: "0 16px", border: `2px solid ${B.text}`, borderRadius: 3, background: B.text, color: B.white, fontFamily: FONT.body, fontWeight: 700, fontSize: 13, letterSpacing: "0.04em", textTransform: "uppercase", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 };
export const btnLine = { ...btnInk, background: "transparent", color: B.text, border: `2px solid ${B.border}` };
export const btnBrand = { ...btnInk, background: B.accent, border: `2px solid ${B.accent}` };
