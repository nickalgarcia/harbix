// src/CopyButton.jsx
// Copies text to the clipboard and says so for a moment. Nothing is sent
// anywhere: the owner pastes it into their own email or text.

import { useEffect, useRef, useState } from "react";
import { Copy, Check } from "lucide-react";
import { btnBrand } from "./ui";

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    console.error("Copy failed:", e);
    return false;
  }
}

export default function CopyButton({ text, label = "Copy", style, onCopied, disabled }) {
  const [state, setState] = useState(""); // "", "copied", "failed"
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    const ok = await copyText(text);
    setState(ok ? "copied" : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState(""), 2000);
    if (ok) onCopied?.();
  };
  return (
    <button type="button" onClick={copy} disabled={disabled || !text} style={{ ...btnBrand, ...style }}>
      {state === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Couldn't copy" : label}</span>
    </button>
  );
}
