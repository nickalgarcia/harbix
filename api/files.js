// api/files.js
// POST /api/files  { files: [{ path, name }] }   (owner only, Bearer Firebase ID token)
// Short-lived signed read URLs for letter attachments, so the dashboard can
// show thumbnails and open files. Clients never call this.

import { verifyOwner, getAdminBucket } from "./_lib/admin.js";
import { rateLimited }                 from "./_lib/ratelimit.js";
import { PATH_RE, readUrls }           from "./_lib/storage.js";

const MAX_PER_CALL = 100;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });

  let owner;
  try {
    owner = await verifyOwner(req);
  } catch (err) {
    return res.status(err.status || 401).json({ error: "unauthorized" });
  }
  if (await rateLimited(`files:${owner.uid}`, 60, 60)) return res.status(429).json({ error: "rate_limited" });

  const { files } = req.body || {};
  if (!Array.isArray(files) || files.length === 0 || files.length > MAX_PER_CALL
      || !files.every(f => typeof f?.path === "string" && PATH_RE.test(f.path))) {
    return res.status(400).json({ error: "bad_files" });
  }

  try {
    const result = await readUrls(getAdminBucket(), files.map(f => ({ path: f.path, name: typeof f.name === "string" ? f.name : "" })));
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    console.error("files failed:", err.message);
    return res.status(500).json({ error: "files_failed" });
  }
}
