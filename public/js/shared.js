// Helpers shared by every page: API calls, escaping, money, and the lead magnet cover.

export const $ = (id) => document.getElementById(id);

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const money = (cents) => "$" + (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 });

/** Folder the site is served from: "/" normally, "/lead-machine/" for the static demo on GitHub Pages. */
export const ROOT = new URL("../", import.meta.url).pathname;

// The static demo has no Worker behind it. static-demo/build.mjs sets this to true and adds
// js/demo/api.js, which answers the same calls in the browser with sample results.
const STATIC_DEMO = false;

/** Call the Worker. Resolves with the JSON body; rejects with an Error carrying .code and .status. */
export async function api(path, body) {
  if (STATIC_DEMO) return (await import("./demo/api.js")).handle(path, body);
  let res;
  try {
    res = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error("We couldn't reach the server. Check your connection and try again."), { code: "network" });
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const e = data?.error || {};
    throw Object.assign(new Error(e.message || "Something went wrong. Please try again."), { code: e.code || "error", status: res.status });
  }
  return data;
}

let configPromise;
/** Public settings and the price list. Fetched once per page. */
export const loadConfig = () => (configPromise ||= api("/api/config"));

/* ---------- cover ---------- */

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const shade = (h, amount) => hex(rgb(h).map((v) => v * (1 - amount)));
function luminance(h) {
  const [r, g, b] = rgb(h).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v || "");

function initials(name) {
  const words = String(name || "").replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "•").slice(0, 2)).toUpperCase();
}

/**
 * Draw a lead magnet cover into `el` using the brand's own colour and logo.
 * No image generation: it is plain HTML, so it is instant and always legible.
 */
export function renderCover(el, brand, magnet) {
  const c = isHex(brand.color) ? brand.color : "#1e293b";
  const dark = luminance(c) < 0.42;
  // The highlight bar uses the brand's second colour when it stands out from the first.
  const hi = isHex(brand.accent) && Math.abs(luminance(brand.accent) - luminance(c)) > 0.08 ? brand.accent : dark ? "#ffffff" : "#0f172a";
  const logo = /^https:\/\//.test(brand.logo || "") ? `<img src="${esc(brand.logo)}" alt="" referrerpolicy="no-referrer">` : esc(initials(brand.name));

  el.className = "cover";
  el.style.cssText = `--c:${c};--c2:${shade(c, 0.28)};--on:${dark ? "#fff" : "#0f172a"};--hi:${hi}`;
  el.innerHTML = `
    <div class="cv-top"><span class="cv-logo">${logo}</span><span class="cv-tag">${esc(magnet.formatLabel || magnet.format)}</span></div>
    <div class="cv-main"><div class="cv-rule"></div><h3 class="cv-title">${esc(magnet.title)}</h3><p class="cv-sub">${esc(magnet.subtitle)}</p></div>
    <div class="cv-foot"><b>${esc(brand.name)}</b><span>${esc(brand.domain || "")}</span></div>`;
  // Some sites block their logo from loading elsewhere; fall back to the business's initials.
  const img = el.querySelector(".cv-logo img");
  if (img) img.addEventListener("error", () => { img.parentNode.textContent = initials(brand.name); });
}

/* ---------- small page helpers ---------- */

/**
 * Read and check the lead fields. Returns { name, company, email }, or null after showing what
 * is missing in `error` and moving the cursor there. `name` is left out where the page already
 * has the visitor's name (the landing page asks for it with the website).
 */
export function readLead({ name, company, email, error }) {
  const v = { name: name ? name.value.trim() : "", company: company.value.trim(), email: email.value.trim() };
  const bad = name && !v.name ? [name, "Please enter your name."]
    : !v.company ? [company, "Please enter your company name."]
    : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email) ? [email, "Please enter a valid email address."]
    : null;
  error.textContent = bad ? bad[1] : "";
  if (bad) { bad[0].focus(); return null; }
  return v;
}

/** Wire a website form: validates, then calls onSubmit(url, name). */
export function websiteForm({ form, name, input, consent, error }, onSubmit) {
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const who = name.value.replace(/\s+/g, " ").trim();
    if (!who) { error.textContent = "Please enter your name."; name.focus(); return; }
    const value = input.value.trim();
    const looksLikeSite = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(value);
    if (!looksLikeSite) { error.textContent = "Please enter your website address, like yourbusiness.com."; input.focus(); return; }
    if (!consent.checked) { error.textContent = "Please confirm that you own or represent this website."; consent.focus(); return; }
    error.textContent = "";
    onSubmit(value, who);
  });
}
