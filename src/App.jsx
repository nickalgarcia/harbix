// src/App.jsx
// Phaseline entry: routes between a client's private page (/c/<token>),
// the owner's sign-in, and the owner's dashboard.

import { useEffect, useState } from "react";
import {
  signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged
} from "firebase/auth";
import { auth, googleProvider } from "./firebase";
import { turnOffPush, setBadge } from "./push";
import { B, PhaselineLogo } from "./theme";
import Dashboard from "./Dashboard";
import ClientPage from "./ClientPage";

// Only the owner (VITE_OWNER_EMAIL) can sign in. Firestore rules enforce the same.
const OWNER_EMAIL = (import.meta.env.VITE_OWNER_EMAIL || "").toLowerCase();
function isOwner(user) {
  return !!(OWNER_EMAIL && user?.email && user.emailVerified !== false && user.email.toLowerCase() === OWNER_EMAIL);
}

function ownerFrom(user) {
  const name = user.displayName || user.email;
  return {
    id:     user.uid,
    name,
    email:  user.email,
    avatar: name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase(),
    photo:  user.photoURL,
  };
}

// A client's private link: /c/<token>
const CLIENT_TOKEN =
  typeof window !== "undefined" && window.location.pathname.startsWith("/c/")
    ? decodeURIComponent(window.location.pathname.slice(3).split("/")[0])
    : null;

// ── Google Login ──────────────────────────────────────────────
// Popup first, in every browser. The redirect flow is only a fallback for
// a blocked popup: with authDomain on firebaseapp.com, Safari's storage
// partitioning hides the redirect result from the app, so a redirect
// sign-in lands back on this screen still signed out.
function GoogleLogin({ onLogin }) {
  const [loading, setLoading] = useState(false);
  const [err, setErr]         = useState("");

  const handleGoogleLogin = async () => {
    setLoading(true); setErr("");
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const email  = result.user.email;
      if (!isOwner(result.user)) {
        await signOut(auth);
        setErr("This dashboard is private.");
        setLoading(false);
        return;
      }
      const name = result.user.displayName || email;
      const agent = {
        id:     result.user.uid,
        name,
        email,
        avatar: name.split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase(),
        photo:  result.user.photoURL,
      };
      onLogin(agent);
    } catch (e) {
      if (e?.code === "auth/popup-blocked") {
        // Page navigates to Google and back; App's redirect handler picks it up.
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (e?.code !== "auth/popup-closed-by-user" && e?.code !== "auth/cancelled-popup-request") {
        console.error("Google sign-in failed:", e);
        setErr("Sign-in failed. Please try again.");
      }
    }
    setLoading(false);
  };

  return (
    <div style={{ minHeight:"100vh", background:`linear-gradient(160deg,${B.deep} 0%,${B.navy} 100%)`, display:"flex", alignItems:"center", justifyContent:"center", padding:24, fontFamily:"'Bricolage Grotesque',system-ui,sans-serif" }}>
      <div style={{ background:B.white, borderRadius:4, border:`3px solid ${B.text}`, padding:"40px 32px", width:"100%", maxWidth:380, textAlign:"center", boxShadow:"0 20px 60px rgba(0,0,0,0.35)" }}>
        <div style={{ display:"flex", justifyContent:"center" }}><PhaselineLogo size="lg" /></div>
        <p style={{ color:B.textSub, fontSize:13, margin:"8px 0 28px", lineHeight:1.5 }}>Private dashboard</p>
        <div style={{ background:B.offWhite, borderRadius:4, padding:"14px 16px", marginBottom:24, border:`1px solid ${B.border}` }}>
          <div style={{ fontSize:13, color:B.textSub, lineHeight:1.6 }}>
            Sign in with your Google account to open the dashboard.
          </div>
        </div>
        {err && (
          <div style={{ background:B.redBg, border:`1px solid ${B.red}`, borderRadius:10, padding:"10px 14px", marginBottom:16, fontSize:13, color:B.redText }}>{err}</div>
        )}
        <button onClick={handleGoogleLogin} disabled={loading} style={{ width:"100%", padding:"13px 20px", borderRadius:4, border:`1.5px solid ${B.border}`, background:B.white, cursor:loading?"default":"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:10, fontSize:14, fontWeight:700, color:B.text, fontFamily:"inherit", opacity:loading?0.7:1, boxShadow:"0 1px 4px rgba(0,0,0,0.08)" }}>
          <svg width="18" height="18" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.2l6.8-6.8C35.8 2.3 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.2 17.7 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17z"/>
            <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.1.8-4.6l-7.9-6.1A23.9 23.9 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.9-6.1z"/>
            <path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2 1.4-4.6 2.2-7.7 2.2-6.3 0-11.6-3.7-13.5-9.1l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/>
          </svg>
          {loading?"Signing in…":"Continue with Google"}
        </button>
        <p style={{ marginTop:18, fontSize:11, color:B.muted, lineHeight:1.5 }}>Only the owner can sign in here.</p>
      </div>
    </div>
  );
}

export default function App() {
  if (CLIENT_TOKEN) return <ClientPage token={CLIENT_TOKEN} />;
  return <OwnerApp />;
}

function OwnerApp() {
  const [owner, setOwner] = useState(undefined); // undefined = still checking

  // Fallback for the redirect sign-in flow (used only when a popup is blocked).
  useEffect(() => {
    getRedirectResult(auth).then(async (result) => {
      if (!result) return;
      if (!isOwner(result.user)) { await signOut(auth); return; }
      setOwner(ownerFrom(result.user));
    }).catch(err => console.error("Google redirect sign-in failed:", err));
  }, []);

  useEffect(() => onAuthStateChanged(auth, async (user) => {
    if (user && isOwner(user)) { setOwner(ownerFrom(user)); return; }
    if (user) await signOut(auth); // signed in, but not the owner
    setOwner(null);
  }), []);

  // Alerts quote client letters, so a signed-out device stops getting them.
  const handleLogout = async () => { await turnOffPush(); setBadge(0); await signOut(auth); setOwner(null); };

  if (owner === undefined) return (
    <div style={{ minHeight:"100vh", background:B.text, display:"flex", alignItems:"center", justifyContent:"center" }}>
      <PhaselineLogo dark size="lg" />
    </div>
  );

  if (!owner) return <GoogleLogin onLogin={setOwner} />;
  return <Dashboard owner={owner} onLogout={handleLogout} />;
}
