// api/_lib/ratelimit.js
// Fixed-window rate limit per key using Upstash Redis REST.
// Fails open (logs a warning) when Upstash isn't configured or errors, so a
// missing env var never blocks a client from sending an update.

export async function rateLimited(key, limit, windowSeconds) {
  const url   = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    console.warn("rate limit not configured (UPSTASH_REDIS_REST_URL/TOKEN missing), skipping");
    return false;
  }
  try {
    const res = await fetch(`${url}/pipeline`, {
      method:  "POST",
      headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
      body:    JSON.stringify([["INCR", key], ["EXPIRE", key, windowSeconds, "NX"]]),
    });
    if (!res.ok) { console.warn(`Upstash returned ${res.status}, failing open`); return false; }
    const data  = await res.json();
    const count = data?.[0]?.result;
    return typeof count === "number" && count > limit;
  } catch (err) {
    console.warn("Upstash request failed:", err.message, "failing open");
    return false;
  }
}

export function clientIP(req) {
  return (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
}
