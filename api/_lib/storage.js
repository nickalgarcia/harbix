// api/_lib/storage.js
// Files clients attach to a letter: screenshots of an issue and project
// assets (style guides, mockups, logos).
//
// Clients aren't signed in, so they can't write to Storage under rules.
// Instead /api/submit hands out one short-lived signed upload URL per file,
// bound to its type and a size cap; the browser PUTs the file straight to
// the bucket; then /api/submit-files checks what arrived. Files live at
//   letters/{letterId}/{attachmentId}.{ext}
// and only the owner reads them, through short-lived signed read URLs
// (/api/files). Keep the limits in step with UPLOADS in src/catalog.js.

import { randomBytes } from "node:crypto";

export const FILE_TYPES = {
  "image/png":       "png",
  "image/jpeg":      "jpg",
  "image/webp":      "webp",
  "image/gif":       "gif",
  "application/pdf": "pdf",
};
export const PURPOSES = ["screenshot", "asset"];

export const MAX_FILES       = 8;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_BYTES   = 20 * 1024 * 1024;

const UPLOAD_MINUTES = 15;
const READ_MINUTES   = 60;

export const maxBytesFor = (type) => (type === "application/pdf" ? MAX_PDF_BYTES : MAX_IMAGE_BYTES);
export const isImage     = (type) => typeof type === "string" && type.startsWith("image/");

// Only paths this app writes: letters/<letter id>/<attachment id>.<ext>
export const PATH_RE = /^letters\/[A-Za-z0-9]{1,64}\/[a-z0-9]{1,40}\.(png|jpg|webp|gif|pdf)$/;

// A display name: no folders, no control characters, not too long.
function displayName(name, ext) {
  const base = String(name ?? "").split(/[\\/]/).pop().replace(/\p{Cc}/gu, "").trim();
  return (base || `file.${ext}`).slice(0, 120);
}

// Check the client's file list before anything is saved.
// Returns { files } (possibly empty) or { error } with a client error code.
export function cleanFileList(raw) {
  if (raw == null) return { files: [] };
  if (!Array.isArray(raw)) return { error: "bad_files" };
  if (raw.length > MAX_FILES) return { error: "too_many_files" };
  const files = [];
  for (const f of raw) {
    const ext = FILE_TYPES[f?.type];
    if (!ext) return { error: "bad_file_type" };
    const size = f?.size;
    if (!Number.isInteger(size) || size <= 0) return { error: "bad_files" };
    if (size > maxBytesFor(f.type)) return { error: "file_too_big" };
    files.push({
      name:    displayName(f.name, ext),
      type:    f.type,
      size,
      purpose: PURPOSES.includes(f.purpose) ? f.purpose : "asset",
      ext,
    });
  }
  return { files };
}

// The attachment records stored on the letter, before anything uploads.
export function newAttachments(letterId, files) {
  return files.map(f => {
    const id = randomBytes(8).toString("hex");
    return {
      id,
      path:    `letters/${letterId}/${id}.${f.ext}`,
      name:    f.name,
      type:    f.type,
      size:    f.size,
      purpose: f.purpose,
      status:  "uploading",
    };
  });
}

// One signed PUT URL per attachment. The browser must send exactly these
// headers with the upload, or Storage refuses it.
export async function uploadTargets(bucket, attachments) {
  return Promise.all(attachments.map(async a => {
    const headers = {
      "Content-Type":                a.type,
      "x-goog-content-length-range": `0,${maxBytesFor(a.type)}`,
    };
    const [url] = await bucket.file(a.path).getSignedUrl({
      version:          "v4",
      action:           "write",
      expires:          Date.now() + UPLOAD_MINUTES * 60_000,
      contentType:      a.type,
      extensionHeaders: { "x-goog-content-length-range": headers["x-goog-content-length-range"] },
    });
    return { id: a.id, url, headers };
  }));
}

// After the browser says it's done: which files really arrived, with the
// right type and a size under the cap. Anything else is deleted and marked
// missing. Returns the updated attachment list.
export async function checkUploads(bucket, attachments) {
  return Promise.all(attachments.map(async a => {
    if (a.status !== "uploading") return a;
    const file = bucket.file(a.path);
    try {
      const [meta] = await file.getMetadata();
      const size = Number(meta.size);
      if (meta.contentType === a.type && size > 0 && size <= maxBytesFor(a.type)) {
        return { ...a, size, status: "ready" };
      }
      await file.delete({ ignoreNotFound: true }).catch(() => {});
      return { ...a, status: "missing" };
    } catch (err) {
      if (err?.code !== 404) console.error("checkUploads:", a.path, err.message);
      return { ...a, status: "missing" };
    }
  }));
}

// A filename safe to put in a Content-Disposition header.
const headerName = (name) => String(name ?? "file").replace(/[^A-Za-z0-9._ -]/g, "_").slice(0, 100) || "file";

// Short-lived read URLs for the owner, by path.
export async function readUrls(bucket, files) {
  const out = {};
  await Promise.all(files.map(async ({ path, name }) => {
    try {
      const [url] = await bucket.file(path).getSignedUrl({
        version:             "v4",
        action:              "read",
        expires:             Date.now() + READ_MINUTES * 60_000,
        responseDisposition: `inline; filename="${headerName(name)}"`,
      });
      out[path] = url;
    } catch (err) {
      console.error("readUrls:", path, err.message);
    }
  }));
  return { urls: out, expiresIn: READ_MINUTES * 60 };
}
