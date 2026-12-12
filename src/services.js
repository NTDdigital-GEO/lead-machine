// Thin clients for the outside services the Worker talks to. Each one is optional:
// when its key is not configured the function reports that and the caller carries on.

/* ---------- Cloudflare Turnstile (bot check) ---------- */

export async function verifyTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return true; // not configured: nothing to check
  if (!token) return false;
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(5000) });
    return Boolean((await res.json()).success);
  } catch {
    return false;
  }
}

/* ---------- Brevo (email) ---------- */

const brevo = (env, path, payload) =>
  fetch(`https://api.brevo.com/v3/${path}`, {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });

/** Create or update the contact. Custom attributes must already exist in the Brevo account. */
export async function brevoUpsert(env, email, attributes = {}) {
  if (!env.BREVO_API_KEY) return "not_configured";
  const base = { email, updateEnabled: true };
  const listId = Number(env.BREVO_LIST_ID);
  if (listId) base.listIds = [listId];
  let res = await brevo(env, "contacts", { ...base, attributes });
  // An attribute that has not been created in Brevo makes the whole call fail. Keep the contact
  // anyway: first with just the name (attributes every Brevo account has), then with the email alone.
  if (res.status === 400) {
    const names = Object.fromEntries(["FIRSTNAME", "LASTNAME"].filter((k) => attributes[k]).map((k) => [k, attributes[k]]));
    if (Object.keys(names).length) res = await brevo(env, "contacts", { ...base, attributes: names });
    if (res.status === 400) res = await brevo(env, "contacts", base);
  }
  return res.ok ? "ok" : `error ${res.status}`;
}

const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** E1: deliver the lead magnet the visitor asked for. */
export async function sendDeliveryEmail(env, { email, name, title, formatLabel, link }) {
  if (!env.BREVO_API_KEY || !env.BREVO_SENDER_EMAIL) return "not_configured";
  const t = escHtml(title), f = escHtml(formatLabel.toLowerCase()), l = escHtml(link);
  const first = escHtml(String(name || "").split(" ")[0]);
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#0f172a;max-width:560px">
<p>${first ? `Hi ${first}, your` : "Your"} ${f} is ready:</p>
<p style="font-size:20px;font-weight:bold;margin:0 0 16px">${t}</p>
<p><a href="${l}" style="display:inline-block;background:#ff5b3a;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px">Open your ${f}</a></p>
<p>Three ways to put it to work this week:</p>
<ol><li>Add it to your website with a short sign-up form.</li><li>Share it on your social pages.</li><li>Use it as the offer in your next ad.</li></ol>
<p>It was generated from your public website content, so read it through and adjust anything that isn't quite right.</p>
<p style="font-size:13px;color:#475569;margin-top:28px">NTD Digital · 1995 El Camino Real, Suite 202, Santa Clara, CA 95050<br>You are receiving this because you asked for this lead magnet on our website.</p>
</div>`;
  const res = await brevo(env, "smtp/email", {
    sender: { email: env.BREVO_SENDER_EMAIL, name: env.BREVO_SENDER_NAME || "NTD Digital" },
    to: [name ? { email, name } : { email }],
    subject: `Your lead magnet is ready: ${title}`.slice(0, 200),
    htmlContent: html,
  });
  return res.ok ? "ok" : `error ${res.status}`;
}

/* ---------- Stripe (checkout) ---------- */

/** Creates a hosted Checkout Session and returns its URL. Card details never touch this site. */
export async function createCheckout(env, { orderId, lines, email, magnetId, origin, back }) {
  const p = new URLSearchParams();
  p.set("mode", "payment");
  p.set("client_reference_id", orderId);
  p.set("success_url", `${origin}/services/?paid=${orderId}${magnetId ? `&lead=${magnetId}` : ""}`);
  p.set("cancel_url", `${origin}${back}`);
  p.set("metadata[order_id]", orderId);
  if (magnetId) p.set("metadata[lead]", magnetId);
  p.set("metadata[items]", lines.map((l) => l.code).join(","));
  if (email) p.set("customer_email", email);
  lines.forEach((l, i) => {
    p.set(`line_items[${i}][quantity]`, "1");
    p.set(`line_items[${i}][price_data][currency]`, "usd");
    p.set(`line_items[${i}][price_data][unit_amount]`, String(l.amount));
    p.set(`line_items[${i}][price_data][product_data][name]`, l.name);
  });
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "content-type": "application/x-www-form-urlencoded", "idempotency-key": orderId },
    body: p,
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) throw new Error(`stripe: ${data?.error?.message || res.status}`);
  return data.url;
}

/** Checks the Stripe-Signature header. Returns the parsed event, or null if it does not verify. */
export async function verifyStripeEvent(env, rawBody, header) {
  if (!env.STRIPE_WEBHOOK_SECRET || !header) return null;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.trim().split("=")));
  const t = Number(parts.t);
  if (!t || !parts.v1 || Math.abs(Date.now() / 1000 - t) > 300) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${rawBody}`)));
  const expected = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (expected.length !== parts.v1.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ parts.v1.charCodeAt(i);
  if (diff) return null;
  try {
    return JSON.parse(rawBody);
  } catch {
    return null;
  }
}
