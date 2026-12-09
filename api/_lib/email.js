// api/_lib/email.js
// Shared Resend send helper + email layout for Phaseline.
// The only email Phaseline sends is the client confirmation (received / error).
// The underscore prefix on _lib keeps Vercel from deploying this as an endpoint.
//
// Required env var:  RESEND_API_KEY
// Required env vars: RESEND_FROM      (e.g. "Nick Garcia <updates@nickalgarcia.com>")
//                    RESEND_REPLY_TO  (where client replies should land)

const FROM     = process.env.RESEND_FROM;
const REPLY_TO = process.env.RESEND_REPLY_TO;

// ── Brand palette (client-facing emails stay clean and simple) ─────────────────────────────
const BRAND = {
  navy:    "#15130F",
  orange:  "#355E3B",
  text:    "#1F2937",
  textSub: "#6B7280",
  border:  "#E5E7EB",
  offWhite:"#F8F7F4",
  green:   "#15803D",
  red:     "#991B1B",
};

// ── Core send function ────────────────────────────────────────────────────────
export async function sendEmail({ to, subject, html, replyTo }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY is not configured");
  if (!FROM)   throw new Error("RESEND_FROM is not configured");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type":  "application/json",
    },
    body: JSON.stringify({
      from:     FROM,
      to:       Array.isArray(to) ? to : [to],
      subject,
      html,
      ...((replyTo || REPLY_TO) ? { reply_to: replyTo || REPLY_TO } : {}),
    }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Resend failed (${res.status}): ${text}`);
  }
  return JSON.parse(text); // { id: "..." }
}

// ── Helpers ───────────────────────────────────────────────────────────────────
// Escape user-provided strings so ticket text can't inject HTML into emails
export function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Escape + preserve line breaks (for multi-line messages)
export function escMultiline(str) {
  return esc(str).replace(/\n/g, "<br>");
}

// Shared outer layout — header bar, white card, footer
export function layout(title, bodyHtml) {
  return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:${BRAND.offWhite};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.offWhite};padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid ${BRAND.border};font-family:'Segoe UI',Arial,sans-serif;">
        <tr>
          <td style="background:${BRAND.navy};padding:18px 28px;">
            <span style="color:#ffffff;font-size:17px;font-weight:700;letter-spacing:0.5px;">Nick Garcia</span>
            <span style="color:${BRAND.orange};font-size:13px;font-weight:600;padding-left:10px;">${esc(title)}</span>
          </td>
        </tr>
        <tr><td style="padding:26px 28px;color:${BRAND.text};font-size:14px;line-height:1.6;">
          ${bodyHtml}
        </td></tr>
        <tr>
          <td style="padding:14px 28px;border-top:1px solid ${BRAND.border};color:${BRAND.textSub};font-size:11.5px;">
            Nick Garcia &middot; <a href="https://nickalgarcia.com" style="color:${BRAND.textSub};">nickalgarcia.com</a>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// Label/value detail row
export function row(label, valueHtml) {
  return `<tr>
    <td style="padding:6px 0;color:${BRAND.textSub};font-size:12.5px;width:120px;vertical-align:top;">${label}</td>
    <td style="padding:6px 0;color:${BRAND.text};font-size:13.5px;">${valueHtml}</td>
  </tr>`;
}

// Templates: the client confirmation (received / error) lands with /api/submit.
