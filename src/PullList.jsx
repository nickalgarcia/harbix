// src/PullList.jsx
// Home ("/"): the pull list, then every long box.
//
// The pull list gathers open panels from every client into four groups,
// each panel once, in its first matching group:
//   Urgent       marked urgent
//   On hold      blocked
//   In progress  doing
//   Gone quiet   to do, and untouched for 7+ days
// Keep the groups in step with pullListGroups in api/_lib/assist.js.
// Above it, a saved AI summary line (see Summary.jsx). Clicking a panel
// opens its drawer in its client's box. Below, the long boxes themselves.

import { useState } from "react";
import { Flame, PauseCircle, Clock, Moon, Sparkles, Plus, ChevronDown, ChevronUp } from "lucide-react";
import { B, FONT } from "./theme";
import { label, btnInk, btnLine } from "./ui";
import { inkFor, labelFor, issueLabel, SIZES, waitingAsk, nudgeDue } from "./catalog";
import { useAllPanels } from "./data";
import { timeAgo } from "./time";
import SectionHead from "./SectionHead";
import Summary from "./Summary";
import { NewClientForm } from "./LongBoxes";

const QUIET_DAYS = 7;
const DAY = 86_400_000;
const millis = (t) => t?.toMillis?.() ?? 0;
const quietDays = (p, now) => (millis(p.updatedAt) ? Math.floor((now - millis(p.updatedAt)) / DAY) : 0);
const shortDate = (t) => (millis(t) ? new Date(millis(t)).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");

const GROUPS = [
  { key: "urgent",  title: "Urgent",      icon: Flame,       color: B.red },
  { key: "blocked", title: "On hold",     icon: PauseCircle, color: B.text },
  { key: "doing",   title: "In progress", icon: Clock,       color: B.accent },
  { key: "quiet",   title: "Gone quiet",  icon: Moon,        color: B.textSub, hint: "To do, untouched for a week or more" },
];

function groupPanels(panels, liveClients, now) {
  const groups = { urgent: [], blocked: [], doing: [], quiet: [] };
  for (const p of panels) {
    if (!liveClients.has(p.clientId) || !["todo", "doing", "blocked"].includes(p.status)) continue;
    if (p.urgency === "urgent") groups.urgent.push(p);
    else if (p.status === "blocked") groups.blocked.push(p);
    else if (p.status === "doing") groups.doing.push(p);
    else if (millis(p.updatedAt) && quietDays(p, now) >= QUIET_DAYS) groups.quiet.push(p);
  }
  // Longest waiting first.
  const oldest = (a, b) => millis(a.updatedAt) - millis(b.updatedAt);
  groups.urgent.sort((a, b) => millis(a.createdAt) - millis(b.createdAt));
  groups.blocked.sort((a, b) => millis(a.statusAt || a.updatedAt) - millis(b.statusAt || b.updatedAt));
  groups.doing.sort(oldest);
  groups.quiet.sort(oldest);
  return groups;
}

function chip(color, dashed) {
  return { ...label, fontSize: 11, color, border: `1.5px ${dashed ? "dashed" : "solid"} ${dashed ? B.streetlight : color}`, padding: "0 6px", borderRadius: 2, whiteSpace: "nowrap" };
}

function Row({ panel, client, projects, now, onOpen }) {
  const ink = inkFor(client.color);
  const quiet = quietDays(panel, now);
  const waiting = !!waitingAsk(panel);
  const due = waiting && nudgeDue(panel, now);
  let when = `Touched ${timeAgo(panel.updatedAt) || "just now"}`;
  if (panel.status === "blocked" && panel.statusAt) when = `On hold since ${shortDate(panel.statusAt)}`;
  else if (panel.status === "doing" && panel.statusAt) when = `Started ${shortDate(panel.statusAt)}`;
  return (
    <li>
      <button type="button" onClick={onOpen} className="pl-card"
        style={{ width: "100%", textAlign: "left", cursor: "pointer", background: B.white, color: B.text, fontFamily: FONT.body,
          border: `1px solid ${B.border}`, borderLeft: `6px solid ${ink.hex}`, padding: "10px 12px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
          <span style={{ ...label, fontSize: 11, color: B.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {client.name}<span style={{ color: B.textSub }}> · {issueLabel(projects, panel.projectId)}</span>
          </span>
          <span style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.3, overflowWrap: "anywhere" }}>{panel.title}</span>
        </span>
        <span style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          {panel.urgency === "urgent" && panel.status === "blocked" && <span style={chip(B.text)}>On hold</span>}
          {panel.urgency === "urgent" && panel.status === "doing" && <span style={chip(B.accent)}>In progress</span>}
          {waiting && (due
            ? <span style={{ ...chip(B.text), background: B.streetlight, borderColor: B.streetlight }}>Nudge due</span>
            : <span style={chip(B.text)}>Waiting on client</span>)}
          {!waiting && panel.status !== "todo" && quiet >= QUIET_DAYS && <span style={chip(B.text, true)}>Quiet {quiet} days</span>}
          {panel.size && <span style={chip(B.text)}>{labelFor(SIZES, panel.size)}</span>}
          <span style={{ fontSize: 12, color: B.textSub, whiteSpace: "nowrap" }}>{when}</span>
        </span>
      </button>
    </li>
  );
}

function BoxCard({ client, open, unread, onOpen }) {
  const ink = inkFor(client.color);
  return (
    <li>
      <button type="button" onClick={onOpen} className="pl-card"
        style={{ width: "100%", height: "100%", minHeight: 76, textAlign: "left", cursor: "pointer", background: ink.light, color: B.text, fontFamily: FONT.body,
          border: `2px solid ${B.text}`, borderTop: `8px solid ${ink.hex}`, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={{ fontFamily: FONT.display, fontSize: 20, lineHeight: 1.1, overflowWrap: "anywhere" }}>{client.name}</span>
        <span style={{ ...label, fontSize: 11, color: B.text }}>
          {open} open{unread ? <span style={{ color: B.accent }}> · {unread} new</span> : null}
        </span>
      </button>
    </li>
  );
}

// clients, projects: live rows (null while loading). unreadByClient:
// { clientId: count }. onOpenPanel(clientId, panelId), onSelect(clientId).
export default function PullList({ clients, projects, unreadByClient, error, onOpenPanel, onSelect }) {
  const { rows: panels, error: panelsError } = useAllPanels();
  const [adding, setAdding] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  // "Now" for quiet days, fixed per visit so rows don't shuffle while open.
  const [now] = useState(() => Date.now());

  if (error) return <div role="alert" style={{ marginTop: 28, border: `2px solid ${B.red}`, padding: 18, color: B.redText, fontSize: 14 }}>Couldn't load your long boxes. Refresh the page to try again.</div>;
  if (clients === null || projects === null) return <div style={{ ...label, paddingTop: 28 }}>Pulling this week's list…</div>;

  const active   = clients.filter(c => c.active !== false);
  const archived = clients.filter(c => c.active === false);
  const byId     = new Map(clients.map(c => [c.id, c]));
  const groups   = panels ? groupPanels(panels, new Set(active.map(c => c.id)), now) : null;
  const total    = groups ? Object.values(groups).reduce((n, g) => n + g.length, 0) : 0;
  const openFor  = (id) => (panels || []).filter(p => p.clientId === id && p.status !== "done").length;
  const changedSince = (at) => (panels || []).some(p => millis(p.updatedAt) > at || millis(p.createdAt) > at);

  return (
    <div style={{ paddingTop: 28, display: "flex", flexDirection: "column", gap: 28 }}>
      <section style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <SectionHead as="h1" title="Pull list" plain="Today" size={34} rule>
          {groups && <span style={label}>{total} on the list</span>}
        </SectionHead>

        {clients.length > 0 && (
          <Summary summaryId="pull-list" action="pull-list" heading="The short version" icon={Sparkles}
            changedSince={changedSince} emptyText="No summary yet." />
        )}

        {panelsError && <div role="alert" style={{ border: `2px solid ${B.red}`, padding: 14, color: B.redText, fontSize: 14 }}>Couldn't load panels. Refresh the page to try again.</div>}
        {!groups && !panelsError && <div style={label}>Pulling panels…</div>}
        {groups && total === 0 && (
          <div style={{ border: `2px dashed ${B.border}`, padding: 20, color: B.textSub, fontSize: 15 }}>
            Nothing urgent, on hold, in progress or gone quiet. Open a box below to plan what's next.
          </div>
        )}
        {groups && GROUPS.filter(g => groups[g.key].length).map(g => (
          <div key={g.key} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h2 style={{ margin: 0, ...label, fontSize: 14, color: g.color, display: "flex", alignItems: "center", gap: 6 }}>
              <g.icon size={15} aria-hidden="true" />{g.title} · {groups[g.key].length}
              {g.hint && <span style={{ ...label, fontSize: 11, textTransform: "none", letterSpacing: 0, fontFamily: FONT.body, fontWeight: 400 }}>{g.hint}</span>}
            </h2>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              {groups[g.key].map(p => (
                <Row key={p.id} panel={p} client={byId.get(p.clientId)} projects={projects} now={now} onOpen={() => onOpenPanel(p.clientId, p.id)} />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <SectionHead title="Long boxes" plain="Clients">
          {!adding && <button type="button" style={btnInk} onClick={() => setAdding(true)}><Plus size={15} />New client</button>}
        </SectionHead>
        {adding && (
          <NewClientForm usedInks={clients.map(c => c.color)}
            onCreated={(id) => { setAdding(false); onSelect(id); }} onCancel={() => setAdding(false)} />
        )}
        {clients.length === 0 && !adding && (
          <div style={{ border: `2px dashed ${B.border}`, padding: 28, textAlign: "center", color: B.textSub, display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
            No long boxes yet. Each client gets a box for their projects, updates and tasks.
            <button type="button" style={btnInk} onClick={() => setAdding(true)}><Plus size={15} />Add your first client</button>
          </div>
        )}
        {active.length > 0 && (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
            {active.map(c => <BoxCard key={c.id} client={c} open={openFor(c.id)} unread={unreadByClient[c.id] || 0} onOpen={() => onSelect(c.id)} />)}
          </ul>
        )}
        {archived.length > 0 && (
          <>
            <button type="button" style={{ ...btnLine, border: 0, alignSelf: "flex-start", padding: 0 }} aria-expanded={showArchived} onClick={() => setShowArchived(v => !v)}>
              {showArchived ? <ChevronUp size={15} /> : <ChevronDown size={15} />}Archived · {archived.length}
            </button>
            {showArchived && (
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12, opacity: 0.7 }}>
                {archived.map(c => <BoxCard key={c.id} client={c} open={openFor(c.id)} unread={unreadByClient[c.id] || 0} onOpen={() => onSelect(c.id)} />)}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}
