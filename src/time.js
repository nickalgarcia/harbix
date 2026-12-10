// src/time.js
// "12 min ago" style labels for Firestore timestamps, Dates or ISO strings.
export function timeAgo(val) {
  if (!val) return "";
  const d = val?.toDate ? val.toDate() : new Date(val);
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60)     return "just now";
  if (s < 3600)   return `${Math.floor(s / 60)} min ago`;
  if (s < 86400)  return `${Math.floor(s / 3600)} h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)} d ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
