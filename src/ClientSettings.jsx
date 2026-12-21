// src/ClientSettings.jsx
// A client's Settings tab: name, contact and cover ink, their private link
// (with "New link", which retires the old one), and archiving.

import { useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { RefreshCw, Archive } from "lucide-react";
import { db } from "./firebase";
import { B, FONT } from "./theme";
import { label, input, btnInk, btnLine } from "./ui";
import { COVER_INKS, newLinkToken, clientLinkURL } from "./catalog";
import SectionHead from "./SectionHead";

async function save(client, fields, what) {
  try {
    await updateDoc(doc(db, "clients", client.id), { ...fields, updatedAt: serverTimestamp() });
    return true;
  } catch (e) {
    console.error(`${what} failed:`, e);
    window.alert(`Couldn't ${what}. Try again.`);
    return false;
  }
}

const card = { background: B.white, border: `1px solid ${B.border}`, padding: 20, display: "flex", flexDirection: "column", gap: 14 };

// The parent remounts this per client (key), so the form starts from that
// client's saved values.
export default function ClientSettings({ client }) {
  const [name, setName]       = useState(client.name || "");
  const [contact, setContact] = useState(client.contactName || "");
  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(false);
  const dirty = name.trim() !== (client.name || "") || contact.trim() !== (client.contactName || "");

  const saveDetails = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const ok = await save(client, { name: name.trim().slice(0, 120), contactName: contact.trim().slice(0, 120) }, "save the client");
    setSaving(false);
    if (ok) { setSaved(true); setTimeout(() => setSaved(false), 1800); }
  };

  const regenerate = () => {
    if (!window.confirm(`Make a new link for ${client.name}? The old link will stop working.`)) return;
    save(client, { linkToken: newLinkToken() }, "make a new link");
  };

  const archived = client.active === false;
  const toggleArchive = () => {
    if (!archived && !window.confirm(`Archive ${client.name}? Their box moves to the bottom of the switcher and nothing is deleted, but their private link stops working until you unarchive them.`)) return;
    save(client, { active: archived }, archived ? "unarchive the client" : "archive the client");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 720 }}>
      <SectionHead title="Settings" plain={`About ${client.name}`} />

      <form onSubmit={saveDetails} style={card}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={label}>Client name</span>
          <input style={input} value={name} onChange={e => setName(e.target.value)} maxLength={120} />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={label}>Contact (optional)</span>
          <input style={input} value={contact} onChange={e => setContact(e.target.value)} maxLength={120} />
        </label>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button type="submit" style={btnInk} disabled={saving || !dirty || !name.trim()}>{saving ? "Saving…" : "Save"}</button>
          {saved && <span role="status" style={{ ...label, color: B.accent }}>Saved</span>}
        </div>
      </form>

      <fieldset style={{ ...card, margin: 0 }}>
        <legend style={{ ...label, color: B.text, padding: "0 4px" }}>Cover ink</legend>
        <span style={{ fontSize: 14, color: B.textSub }}>Tints this client's header, issue covers and letters, so you always know whose box you're in.</span>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {COVER_INKS.map(ink => (
            <button key={ink.key} type="button" onClick={() => save(client, { color: ink.key }, "change the cover ink")} aria-pressed={client.color === ink.key} aria-label={ink.name} title={ink.name}
              style={{ width: 44, height: 44, background: ink.hex, border: `3px solid ${client.color === ink.key ? B.text : "transparent"}`, outline: `1px solid ${B.border}`, cursor: "pointer", padding: 0 }} />
          ))}
        </div>
      </fieldset>

      <section style={card} aria-label="Private client link">
        <span style={{ ...label, color: B.text }}>Private client link · report page + update form</span>
        <input readOnly value={clientLinkURL(client.linkToken)} aria-label="Client link" onFocus={e => e.target.select()}
          style={{ ...input, fontFamily: FONT.lettering, fontSize: 15, letterSpacing: "0.02em", background: B.newsprint }} />
        {archived && <span role="note" style={{ fontSize: 14, color: B.redText }}>This link is off while {client.name} is archived. Unarchive below to turn it back on.</span>}
        <span style={{ fontSize: 14, color: B.textSub }}>If the link ends up somewhere it shouldn't, make a new one. The old link stops working right away.</span>
        <div><button type="button" style={btnLine} onClick={regenerate}><RefreshCw size={15} />New link</button></div>
      </section>

      <section style={card} aria-label="Archive">
        <span style={{ ...label, color: B.text }}>{archived ? "Archived" : "Archive"}</span>
        <span style={{ fontSize: 14, color: B.textSub }}>
          {archived ? `${client.name} is archived. Unarchive to move the box back up with your active clients.` : "Done working with this client for now? Archiving keeps everything and moves the box out of the way. Their private link stops working while they're archived."}
        </span>
        <div><button type="button" style={btnLine} onClick={toggleArchive}><Archive size={15} />{archived ? "Unarchive" : "Archive client"}</button></div>
      </section>
    </div>
  );
}
