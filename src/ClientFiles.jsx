// src/ClientFiles.jsx
// A client's Files tab: everything they've attached to their letters,
// grouped by issue. Project files (style guides, mockups, logos) come first,
// then screenshots. Each file links back to the letter it came with.

import { Mail } from "lucide-react";
import { B, FONT } from "./theme";
import { label, btnLine } from "./ui";
import { useFileUrls } from "./data";
import { timeAgo } from "./time";
import { AttachmentTile } from "./Attachments";
import SectionHead from "./SectionHead";

const small = { minHeight: 32, padding: "0 10px", fontSize: 11 };

// Every attachment with the letter it came on, newest letter first.
function filesFromLetters(letters) {
  return letters.flatMap(l => (Array.isArray(l.attachments) ? l.attachments : []).map(f => ({ ...f, letter: l })));
}

function FileRow({ files, urlFor, failed, onOpenLetter }) {
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", gap: 16, flexWrap: "wrap" }}>
      {files.map(f => (
        <li key={`${f.letter.id}-${f.id}`} style={{ display: "flex", flexDirection: "column", gap: 4, width: 120 }}>
          <AttachmentTile file={f} urlFor={urlFor} failed={failed} size={120} />
          <span style={{ ...label, fontSize: 10 }}>{timeAgo(f.letter.createdAt) || "Just now"}</span>
          <button type="button" style={{ ...btnLine, ...small, alignSelf: "flex-start" }} onClick={() => onOpenLetter(f.letter.id)}>
            <Mail size={12} aria-hidden="true" />Letter
          </button>
        </li>
      ))}
    </ul>
  );
}

// letters: this client's letters, newest first. projects: their issues.
export default function ClientFiles({ client, ink, letters, projects, error, onOpenLetter }) {
  const all = filesFromLetters(letters);
  const { urlFor, failed } = useFileUrls(all);

  const groups = [
    ...projects.map(p => ({ key: p.id, title: `#${p.issueNo} ${p.name}`, files: all.filter(f => f.letter.projectId === p.id) })),
    { key: "none", title: "No issue picked", files: all.filter(f => !projects.some(p => p.id === f.letter.projectId)) },
  ].filter(g => g.files.length);

  return (
    <section aria-label="Files" style={{ display: "flex", flexDirection: "column", gap: 16, fontFamily: FONT.body }}>
      <SectionHead title="Files" plain="From the client">
        {all.length > 0 && <span style={{ ...label, fontSize: 14 }}>{all.length} {all.length === 1 ? "file" : "files"}</span>}
      </SectionHead>

      {error && (
        <div role="alert" style={{ border: `2px solid ${B.red}`, padding: 18, color: B.redText, fontSize: 14 }}>
          Couldn't load letters, so the files can't show. Refresh the page to try again.
        </div>
      )}

      {!error && all.length === 0 && (
        <div style={{ border: `2px dashed ${B.border}`, padding: 22, textAlign: "center", color: B.textSub }}>
          No files from {client.name} yet. When they attach screenshots or project files to an update, they'll collect here.
        </div>
      )}

      {failed && <div role="alert" style={{ fontSize: 14, color: B.redText }}>Couldn't load the file links. Refresh to try again.</div>}

      {groups.map(g => {
        const assets = g.files.filter(f => f.purpose !== "screenshot");
        const shots  = g.files.filter(f => f.purpose === "screenshot");
        return (
          <article key={g.key} style={{ background: B.white, border: `1px solid ${B.border}`, borderTop: `4px solid ${ink.hex}`, padding: "16px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{g.title}</h3>
            {assets.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ ...label, color: B.text }}>Project files · {assets.length}</span>
                <FileRow files={assets} urlFor={urlFor} failed={failed} onOpenLetter={onOpenLetter} />
              </div>
            )}
            {shots.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ ...label, color: B.text }}>Screenshots · {shots.length}</span>
                <FileRow files={shots} urlFor={urlFor} failed={failed} onOpenLetter={onOpenLetter} />
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
