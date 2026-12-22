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
// Rough size of a panel. The AI guesses on drafts; the owner can change it.
export const SIZES = [
  { key: "quick",  label: "Quick fix" },
  { key: "half",   label: "Half day" },
  { key: "bigger", label: "Bigger" },
];
export const PANEL_STATUS = [
  { key: "todo",    label: "To do" },
  { key: "doing",   label: "In progress" },
  { key: "blocked", label: "Blocked" },
  { key: "done",    label: "Done" },
];
export const labelFor = (list, key) => list.find(x => x.key === key)?.label || key;

// Where a note on a panel came from. Keys must match firestore.rules.
export const NOTE_SOURCES = [
  { key: "email",  label: "Email" },
  { key: "text",   label: "Text" },
  { key: "call",   label: "Call" },
  { key: "letter", label: "Letter" },
  { key: "note",   label: "My note" },
];

// Today as YYYY-MM-DD in the owner's own time zone (what a date input shows).
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// "Dec 20" (or "Dec 20, 2025" when it isn't this year) for a YYYY-MM-DD date.
export function formatDay(iso) {
  const [y, m, d] = (iso || "").split("-").map(Number);
  if (!y) return "";
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(y !== new Date().getFullYear() ? { year: "numeric" } : {}) });
}

// "#1 New Website", or "No issue" when the panel isn't under one of these.
export const issueLabel = (projects, id) => {
  const p = projects.find(x => x.id === id);
  return p ? `#${p.issueNo} ${p.name}` : "No issue";
};

// Whether the client sees a panel on their page. Letter panels show by
// default, hand-made ones don't; once the owner flips "Show to client",
// that choice wins. Keep in step with shownToClient in api/_lib/clientLink.js.
export function shownToClient(panel) {
  if (panel.visibilitySetAt) return panel.visibleToClient === true;
  return panel.visibleToClient === true || !!panel.sourceLetterId;
}

// What the client reads for each status on their page.
export const CLIENT_STATUS = {
  todo:    "Up next",
  doing:   "In progress",
  blocked: "On hold",
  done:    "Done",
};

// ── Site details on an issue ──────────────────────────────────
// Keys must match firestore.rules.
export const PLATFORMS = [
  { key: "wordpress", label: "WordPress" },
  { key: "webflow",   label: "Webflow" },
  { key: "shopify",   label: "Shopify" },
  { key: "custom",    label: "Custom" },
  { key: "other",     label: "Other" },
];

// A full page URL from the issue's live URL and a path, or "". Mirrors
// pageUrl in api/_lib/draftPanels.js.
export function pageUrlFor(project, path) {
  if (!project?.liveUrl || !path) return "";
  try {
    const u = new URL(path, project.liveUrl);
    return /^https?:$/.test(u.protocol) ? u.toString() : "";
  } catch { return ""; }
}

export const pagesOf = (project) => (Array.isArray(project?.pages) ? project.pages : []).filter(p => p?.name && typeof p.path === "string");

// The page-list entry a panel or draft points at, matched by URL or name.
export function matchPage(project, pageName, pageUrl) {
  if (!pageName && !pageUrl) return null;
  return pagesOf(project).find(p => (pageUrl && pageUrlFor(project, p.path) === pageUrl) || p.name === pageName) || null;
}

// ── Files clients attach to a letter ──────────────────────────
// Keep in step with api/_lib/storage.js.
export const UPLOADS = {
  types:     ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"],
  images:    "image/png,image/jpeg,image/webp,image/gif",
  any:       "image/png,image/jpeg,image/webp,image/gif,application/pdf",
  maxFiles:  8,
  maxImage:  10 * 1024 * 1024,
  maxPdf:    20 * 1024 * 1024,
};
export const maxBytesFor = (type) => (type === "application/pdf" ? UPLOADS.maxPdf : UPLOADS.maxImage);

export const FILE_PURPOSES = {
  screenshot: "Screenshot of the issue",
  asset:      "Project file",
};

export function formatBytes(n) {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export const isImageType = (type) => typeof type === "string" && type.startsWith("image/");

// Short random id for a page-list entry.
export function newPageId() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

// ── Waiting on client ─────────────────────────────────────────
// A blocked panel can wait on the client: the owner writes what's needed
// (waitingOn, written for the client) and switches it on (waitingSince).
// It then shows on their page under "We need from you". A nudge is due
// NUDGE_DAYS after asking, or after the last nudge (nudgedAt).
export const NUDGE_DAYS = 3;
const DAY_MS = 86_400_000;
const millis = (t) => t?.toMillis?.() ?? 0;

// The ask, while it's live. Keep in step with waitingAsk in
// api/_lib/clientLink.js.
export function waitingAsk(panel) {
  if (panel.status !== "blocked" || !panel.waitingSince) return "";
  return typeof panel.waitingOn === "string" ? panel.waitingOn.trim() : "";
}

// Whole days since the client was asked or last nudged (null if unknown).
export function daysSinceAsked(panel, now = Date.now()) {
  const from = Math.max(millis(panel.waitingSince), millis(panel.nudgedAt));
  return from ? Math.floor((now - from) / DAY_MS) : null;
}

export const nudgeDue = (panel, now = Date.now()) => !!waitingAsk(panel) && (daysSinceAsked(panel, now) ?? 0) >= NUDGE_DAYS;

// ── This week's update on the client's page ───────────────────
export const MAX_BLURB = 1200; // keep in step with firestore.rules
export const BLURB_DUE_DAYS = 7;
export function blurbDue(client, now = Date.now()) {
  const at = millis(client?.blurb?.publishedAt);
  return !client?.blurb?.text || !at || now - at >= BLURB_DUE_DAYS * DAY_MS;
}

// ── Hours ─────────────────────────────────────────────────────
export const MAX_HOURS = 999;
// "2.5 h". Quarter hours at most.
export const formatHours = (h) => `${Math.round((Number(h) || 0) * 100) / 100} h`;
// A typed hours value: null for blank, a number rounded to the quarter
// hour, or NaN when it isn't a valid amount.
export function parseHours(s) {
  const t = String(s ?? "").trim();
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > MAX_HOURS) return NaN;
  return Math.round(n * 4) / 4;
}
