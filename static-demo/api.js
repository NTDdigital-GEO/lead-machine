// Stand-in for the Worker's /api/* routes, used only by the static demo on GitHub Pages.
// It runs in the visitor's browser, so:
//   - nothing typed into the pages is sent anywhere;
//   - results are sample templates chosen from the web address alone, because a browser is not
//     allowed to read another website (the Worker does that in the real version);
//   - a "saved" lead magnet lives in this browser only, so its link does not work elsewhere.
// build.mjs copies this file to js/demo/api.js next to the three modules it imports.

import { designFallback, fullFallback } from "../src/fallback.js";
import { publicCatalog, buildOrder } from "../src/catalog.js";
import { tidyDesign, tidyFull } from "../src/shape.js";

const ROOT = new URL("../../", import.meta.url).pathname; // js/demo/api.js -> site folder
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const KEY = "lm-demo:";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (status, code, message) => { throw Object.assign(new Error(message), { code, status }); };

function load(id) {
  try {
    return /^lm_[a-z0-9]{10,}$/.test(id) ? JSON.parse(localStorage.getItem(KEY + id)) : null;
  } catch {
    return null;
  }
}
function save(row) {
  try {
    localStorage.setItem(KEY + row.id, JSON.stringify(row));
  } catch {
    fail(500, "storage", "This preview needs browser storage, which is switched off here. Try a normal (not private) window.");
  }
}
const newId = () => "lm_" + [...crypto.getRandomValues(new Uint8Array(12))].map((b) => (b % 36).toString(36)).join("");

async function generate(body) {
  const domain = String(body?.url || "").trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)) fail(400, "bad_url", "Please enter your website address, like yourbusiness.com.");
  if (body.consent !== true) fail(400, "consent", "Please confirm that you own or represent this website.");
  await wait(4500); // long enough to show the progress steps

  // Only the address is known here; its words pick the sample (a "roofing" address gets the contractor checklist).
  const words = domain.replace(/\.[a-z]+$/, "").replace(/[.\-_]+/g, " ");
  const site = { url: `https://${domain}/`, domain, siteName: "", title: "", description: words, headings: [], pages: [] };
  const design = tidyDesign(designFallback(site));
  const brand = { ...design.brand, name: design.brand.name || domain, domain, color: "", accent: "", logo: `https://${domain}/favicon.ico` };
  const row = { id: newId(), brand, magnet: design.magnet, unlocked: false };
  save(row);
  return { id: row.id, brand, magnet: row.magnet, mode: "static" };
}

function lead(body) {
  const row = load(String(body?.id || ""));
  if (!String(body?.name || "").trim() || !String(body?.company || "").trim()) fail(400, "incomplete", "Please enter your name and company name.");
  if (!EMAIL.test(String(body?.email || "").trim())) fail(400, "bad_email", "Please enter a valid email address.");
  if (!row) fail(404, "not_found", "We couldn't find that preview. Please generate it again.");
  save({ ...row, unlocked: true }); // the name, company and address are not kept
  return { ok: true, link: `${ROOT}m/?id=${row.id}`, emailDelivery: false };
}

function magnet(query) {
  const row = load(query.get("id") || "");
  if (!row) fail(404, "not_found", "We couldn't find that lead magnet.");
  const out = { id: row.id, brand: row.brand, magnet: row.magnet, unlocked: row.unlocked, purchased: [], delivered: false, mode: "static" };
  if (query.get("full") === "1" && row.unlocked) {
    const full = tidyFull(fullFallback(row.brand, row.magnet));
    full.intro = `${row.magnet.subtitle} This is a sample outline: the preview did not read your website. The live version writes each section from what your site says.`;
    out.full = full;
  }
  return out;
}

function checkout(body) {
  if (!buildOrder(body?.items).lines.length) fail(400, "empty", "Please choose at least one service.");
  fail(503, "checkout_unavailable", "This is a preview, so online checkout is switched off. Call (888) 892-3456 and we'll get you started.");
}

// Same routing as the Worker's /api/apply, so the preview shows the right outcome screen.
function apply(body) {
  const a = (k) => String(body?.[k] ?? "").trim();
  const missing = ["name", "email", "company", "website", "budget", "lost_leads"].some((k) => !a(k));
  if (missing || !EMAIL.test(a("email"))) fail(400, "incomplete", "Please fill in the required fields with a valid email.");
  let result = "qualified";
  if (a("budget") === "under_1500") result = "not_yet";
  else if (a("lost_leads").length < 25 || !a("area")) result = "review";
  return { result, bookingUrl: "", demo: true };
}

export async function handle(path, body) {
  const url = new URL(path, "https://demo.invalid");
  await wait(150);
  switch (url.pathname) {
    case "/api/config": return { turnstileSiteKey: "", checkout: false, catalog: publicCatalog() };
    case "/api/generate": return generate(body);
    case "/api/lead": return lead(body);
    case "/api/magnet": return magnet(url.searchParams);
    case "/api/checkout": return checkout(body);
    case "/api/apply": return apply(body);
    default: return fail(404, "not_found", "Not found.");
  }
}
