// src/catalog.js
// Shared Phaseline vocabulary: production stages and client cover inks.

// Project stages follow how a comic gets made.
export const STAGES = [
  { key: "script",   label: "Script",    hint: "Scope and plan" },
  { key: "pencils",  label: "Pencils",   hint: "Wireframes and structure" },
  { key: "inks",     label: "Inks",      hint: "Build" },
  { key: "colors",   label: "Colors",    hint: "Design polish" },
  { key: "letters",  label: "Letters",   hint: "Copy and content" },
  { key: "onstands", label: "On stands", hint: "Live" },
];

export const stageIndex = (key) => Math.max(0, STAGES.findIndex(s => s.key === key));

// One ink per client, used on their long box and issue covers.
// `light` is the cover background; white text passes AA on every `hex`
// except Gold, which takes ink text.
export const COVER_INKS = [
  { key: "gold",  name: "Gold",  hex: "#E0A21B", light: "#FFF4D6", onHex: "#15130F" },
  { key: "steel", name: "Steel", hex: "#2C7DA0", light: "#E3F1F7", onHex: "#FFFFFF" },
  { key: "plum",  name: "Plum",  hex: "#7A4E7E", light: "#F1E7F1", onHex: "#FFFFFF" },
  { key: "slate", name: "Slate", hex: "#5E6B8A", light: "#E6E9F0", onHex: "#FFFFFF" },
  { key: "teal",  name: "Teal",  hex: "#2F7F79", light: "#E1F0EE", onHex: "#FFFFFF" },
  { key: "rust",  name: "Rust",  hex: "#A65A2A", light: "#F6E7DC", onHex: "#FFFFFF" },
];

export const inkFor = (key) => COVER_INKS.find(i => i.key === key) || COVER_INKS[0];

// Unguessable token for a client's private link (144 bits, URL-safe).
export function newLinkToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const clientLinkURL = (token) => `${window.location.origin}/c/${token}`;

// Panels (tasks). Keys must match firestore.rules and api/_lib/draftPanels.js.
export const PANEL_TYPES = [
  { key: "change",   label: "Change" },
  { key: "bug",      label: "Bug" },
  { key: "content",  label: "Content" },
  { key: "question", label: "Question" },
];
export const URGENCY = [
  { key: "low",    label: "Low" },
  { key: "normal", label: "Normal" },
  { key: "urgent", label: "Urgent" },
];
export const PANEL_STATUS = [
  { key: "todo",    label: "To do" },
  { key: "doing",   label: "In progress" },
  { key: "blocked", label: "Blocked" },
  { key: "done",    label: "Done" },
];
export const labelFor = (list, key) => list.find(x => x.key === key)?.label || key;
