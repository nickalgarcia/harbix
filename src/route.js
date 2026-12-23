// src/route.js
// The dashboard's address bar. The open client, tab, issue filter and panel
// all live in the URL, so a refresh, the Back button or a saved link opens
// exactly the same client:
//
//   /box/<clientId>/<tab>?issue=<projectId>&panel=<panelId>
//
// tab is one of TABS. "/" is home: the pull list and every long box.
// Push alerts link to /box/<clientId>/letters?letter=<letterId>. The letter
// is only read when the page opens, and the next move drops it.

import { useCallback, useEffect, useRef, useState } from "react";

export const TABS = ["panels", "issues", "letters", "files", "settings"];

function read() {
  const parts  = window.location.pathname.split("/").filter(Boolean);
  const params = new URLSearchParams(window.location.search);
  const isBox  = parts[0] === "box";
  const tab    = isBox && TABS.includes(parts[2]) ? parts[2] : "panels";
  return {
    clientId: isBox && parts[1] ? decodeURIComponent(parts[1]) : null,
    tab,
    issue:    params.get("issue") || null,
    panel:    params.get("panel") || null,
    letter:   params.get("letter") || null,
  };
}

export function hrefFor({ clientId, tab = "panels", issue = null, panel = null }) {
  if (!clientId) return "/";
  const q = new URLSearchParams();
  if (issue) q.set("issue", issue);
  if (panel) q.set("panel", panel);
  const qs = q.toString();
  return `/box/${encodeURIComponent(clientId)}/${tab}${qs ? `?${qs}` : ""}`;
}

// One screen at a time can ask before the Back/Forward buttons leave it
// (the panel drawer, when it has unsaved edits). guard(nextRoute) returns
// false to stay put.
let guard = null;
let lastHref = typeof window !== "undefined" ? window.location.pathname + window.location.search : "/";

export function useLeaveGuard(fn) {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  useEffect(() => {
    const check = (next) => ref.current(next);
    guard = check;
    return () => { if (guard === check) guard = null; };
  }, []);
}

// For moves the owner didn't start on this page (a clicked push alert): asks
// the open screen first, like the Back button does. false means stay put.
export const canLeave = (next) => !guard || guard(next);

// route: { clientId, tab, issue, panel, letter }.
// go(next, { replace }): next is merged into the current route. Switching
// client resets the tab's filters unless they're given.
export function useRoute() {
  const [route, setRoute] = useState(read);

  useEffect(() => {
    const onPop = () => {
      const next = read();
      if (guard && !guard(next)) {
        // Stay: put the address we were on back.
        window.history.pushState(null, "", lastHref);
        return;
      }
      lastHref = window.location.pathname + window.location.search;
      setRoute(next);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = useCallback((next, { replace = false } = {}) => {
    const cur = read();
    const switching = next.clientId !== undefined && next.clientId !== cur.clientId;
    const merged = switching
      ? { tab: "panels", issue: null, panel: null, ...next }
      : { ...cur, ...next };
    const href = hrefFor(merged);
    if (href !== window.location.pathname + window.location.search) {
      window.history[replace ? "replaceState" : "pushState"](null, "", href);
    }
    lastHref = href;
    setRoute(read());
  }, []);

  return [route, go];
}
