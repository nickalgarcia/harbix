// src/Attachments.jsx
// Files a client attached to a letter: image thumbnails and PDF chips, each
// opening the file in a new tab. Links come from /api/files and last an
// hour (see useFileUrls). Used on letters, in the panel drawer and on the
// Files tab.

import { FileText, ImageOff, Paperclip } from "lucide-react";
import { B, FONT } from "./theme";
import { label } from "./ui";
import { useFileUrls } from "./data";
import { formatBytes, isImageType } from "./catalog";

// One file. urlFor/failed come from a useFileUrls higher up, so a list
// fetches its links in one go.
export function AttachmentTile({ file, urlFor, failed, size = 88 }) {
  const missing = file.status === "missing";
  const url = missing ? null : urlFor(file.path);
  const image = isImageType(file.type);
  const caption = `${file.name}${file.size ? ` · ${formatBytes(file.size)}` : ""}`;
  const box = { width: size, height: size, flexShrink: 0, border: `2px solid ${B.text}`, background: B.newsprint,
    display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", color: B.textSub };

  const inner = missing ? (
    <div style={{ ...box, borderStyle: "dashed", borderColor: B.border }} title={`${file.name} didn't arrive`}><ImageOff size={22} aria-hidden="true" /></div>
  ) : image && url ? (
    <div style={box}><img src={url} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /></div>
  ) : (
    <div style={box}>{image ? <span style={{ ...label, fontSize: 10 }}>{failed ? "No preview" : "Loading"}</span> : <FileText size={26} aria-hidden="true" />}</div>
  );

  const text = (
    <span style={{ width: size, fontSize: 12, lineHeight: 1.3, color: missing ? B.textSub : B.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
      {missing ? "Didn't arrive" : file.name}
    </span>
  );

  const wrap = { display: "flex", flexDirection: "column", gap: 4, textDecoration: "none", color: "inherit", width: size };
  return url
    ? <a href={url} target="_blank" rel="noopener noreferrer" title={caption} style={wrap} aria-label={`Open ${file.name}`}>{inner}{text}</a>
    : <div title={caption} style={wrap}>{inner}{text}</div>;
}

// A letter's attachments, screenshots first, then project files.
// heading: show "Screenshots" / "Project files" captions.
export default function Attachments({ files, size = 88, heading = true }) {
  const list = Array.isArray(files) ? files : [];
  const { urlFor, failed } = useFileUrls(list);
  if (!list.length) return null;
  const groups = [
    { key: "screenshot", files: list.filter(f => f.purpose === "screenshot") },
    { key: "asset",      files: list.filter(f => f.purpose !== "screenshot") },
  ].filter(g => g.files.length);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {groups.map(g => (
        <div key={g.key} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {heading && (
            <span style={{ ...label, display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Paperclip size={12} aria-hidden="true" />{g.key === "screenshot" ? "Screenshots" : "Project files"} · {g.files.length}
            </span>
          )}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {g.files.map(f => <AttachmentTile key={f.id} file={f} urlFor={urlFor} failed={failed} size={size} />)}
          </div>
        </div>
      ))}
      {failed && <span role="alert" style={{ fontSize: 13, color: B.redText, fontFamily: FONT.body }}>Couldn't load the file links. Refresh to try again.</span>}
    </div>
  );
}

