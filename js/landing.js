// Landing page: enter a website, watch it being read, see the lead magnet cover, leave an email.

import { $, esc, money, api, loadConfig, renderCover, websiteForm, readLead, ROOT } from "./shared.js";

const SAMPLE = {
  brand: { name: "Summit Ridge Roofing", domain: "summitridgeroofing.com", color: "#1b4f9c", accent: "#ffb020", logo: "" },
  magnet: {
    formatLabel: "Checklist",
    title: "The 12-Point Roof Replacement Checklist",
    subtitle: "What to check before you sign, so your new roof stays on budget and on schedule.",
  },
};

let current = null; // the visitor's generated lead magnet
let visitor = ""; // their name, asked for with the website and sent along with the email later
let turnstile = { key: "", token: "", widget: null };

renderCover($("heroCover"), SAMPLE.brand, SAMPLE.magnet);

/* ---------- prices and bot check, from the Worker ---------- */

loadConfig()
  .then((cfg) => {
    const { items, bundles } = cfg.catalog;
    document.querySelectorAll("[data-price]").forEach((el) => {
      const b = bundles[el.dataset.price];
      if (b) el.textContent = money(b.price);
    });
    $("pieceGrid").innerHTML = Object.entries(items)
      .map(([, it]) => `<div class="svc"><h3>${esc(it.name)}</h3><p>${esc(it.blurb)}</p><div class="meta"><span class="amt">${money(it.price)}</span><span class="when">${esc(it.delivery)}</span></div></div>`)
      .join("");
    if (cfg.turnstileSiteKey) loadTurnstile(cfg.turnstileSiteKey);
  })
  .catch(() => { $("pieces").hidden = true; });

function loadTurnstile(key) {
  turnstile.key = key;
  window.onTurnstileReady = () => {
    turnstile.widget = window.turnstile.render("#tsBox", {
      sitekey: key,
      callback: (t) => { turnstile.token = t; },
      "expired-callback": () => { turnstile.token = ""; },
    });
  };
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileReady";
  s.async = true;
  document.head.append(s);
}
async function botToken() {
  if (!turnstile.key) return "";
  for (let i = 0; i < 40 && !turnstile.token; i++) await new Promise((r) => setTimeout(r, 250));
  return turnstile.token;
}

/* ---------- generate ---------- */

const show = (name) => ["stProgress", "stError", "stResult"].forEach((id) => { $(id).hidden = id !== name; });
// The closing section offers the visitor's next step: start, leave an email, or open the result.
const closing = (name) => ["finalStart", "finalLead", "finalDone"].forEach((id) => { $(id).hidden = id !== name; });

function progress() {
  const steps = [...$("stSteps").children];
  const bar = $("stBar");
  const set = (n) => steps.forEach((li, i) => { li.className = i < n ? "done" : i === n ? "on" : ""; });
  set(0);
  bar.style.width = "6%";
  // The three stages happen inside one request, so the steps advance on a timer and
  // the last one waits for the real answer.
  const timers = [setTimeout(() => { set(1); bar.style.width = "38%"; }, 3500), setTimeout(() => { set(2); bar.style.width = "70%"; }, 11000), setTimeout(() => { bar.style.width = "90%"; }, 30000)];
  return () => { timers.forEach(clearTimeout); set(3); bar.style.width = "100%"; };
}

async function generate(url, name) {
  visitor = name;
  // The page has two website forms; keep the name in both so neither asks again.
  for (const id of ["n1", "n2"]) $(id).value = name;
  const domain = url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();
  $("stDomain").textContent = domain;
  $("studio").hidden = false;
  show("stProgress");
  $("studio").scrollIntoView({ behavior: "smooth", block: "start" });
  document.querySelectorAll("#f1 button, #f2 button").forEach((b) => { b.disabled = true; });
  const finish = progress();
  const started = Date.now();
  try {
    const data = await api("/api/generate", { url, consent: true, turnstileToken: await botToken() });
    // A reused or very fast result would otherwise flash past before the page settles.
    await new Promise((r) => setTimeout(r, Math.max(0, 1500 - (Date.now() - started))));
    finish();
    await new Promise((r) => setTimeout(r, 450));
    current = data;
    drawResult(data);
  } catch (err) {
    finish();
    $("stErrorMsg").textContent = err.message;
    show("stError");
    closing("finalStart");
  } finally {
    document.querySelectorAll("#f1 button, #f2 button").forEach((b) => { b.disabled = false; });
    if (turnstile.widget !== null && window.turnstile) { turnstile.token = ""; window.turnstile.reset(turnstile.widget); }
  }
}

function drawResult({ id, brand, magnet, mode }) {
  const format = (magnet.formatLabel || "lead magnet").toLowerCase();
  renderCover($("stCover"), brand, magnet);
  $("stTag").textContent = `Free ${format} for ${brand.name}`;
  $("stTitle").textContent = magnet.title;
  $("stSub").textContent = magnet.subtitle;
  const alts = (magnet.title_options || []).filter((t) => t && t !== magnet.title);
  $("stAlts").hidden = !alts.length;
  $("stAlts").innerHTML = alts.length ? `Other title ideas: ${alts.map((t) => `<em>${esc(t)}</em>`).join(" · ")}` : "";
  $("stGets").innerHTML = magnet.bullets.map((b) => `<li><span>${esc(b)}</span></li>`).join("");
  $("stToc").innerHTML = magnet.chapters.map((c) => `<li>${esc(c.title)}</li>`).join("");
  // Three blurred inside pages, each headed by a real chapter title.
  $("stPages").innerHTML = magnet.chapters.slice(0, 3).map((c) => `<div class="pg"><b>${esc(c.title)}</b>${"<i></i>".repeat(9)}</div>`).join("");
  $("stGateTitle").textContent = `Get the full ${format}`;
  $("stSend").textContent = /^[\w' ]{3,28}$/.test(magnet.cta || "") ? magnet.cta : `Send me the full ${format}`;
  $("stSource").textContent = mode === "static"
    ? `Sample result: this preview did not read ${brand.domain}. The live version builds it from your website.`
    : `Generated from the public content of ${brand.domain}. Review it before you publish.`;
  $("flTitle").textContent = `Get your full ${format}`;
  $("flLede").textContent = `“${magnet.title}” is ready to be written. Tell us where to send it.`;
  $("flSend").textContent = $("stSend").textContent;
  $("stGate").hidden = false;
  $("stDone").hidden = true;
  $("erE").textContent = $("erE2").textContent = "";
  closing("finalLead");
  document.querySelectorAll("[data-services]").forEach((a) => {
    const u = new URL(a.getAttribute("href"), location.href);
    u.searchParams.set("lead", id);
    a.setAttribute("href", u.pathname + u.search);
  });
  show("stResult");
  $("studio").scrollIntoView({ behavior: "smooth", block: "start" });
}

for (const n of [1, 2]) {
  websiteForm({ form: $(`f${n}`), name: $(`n${n}`), input: $(`u${n}`), consent: $(`c${n}`), error: $(`er${n}`) }, generate);
}
$("stRetry").addEventListener("click", () => { $("studio").hidden = true; $("u1").scrollIntoView({ behavior: "smooth", block: "center" }); $("u1").focus({ preventScroll: true }); });
document.querySelectorAll("[data-go=top]").forEach((b) => b.addEventListener("click", () => {
  $("f1").scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => ($("n1").value ? $("u1") : $("n1")).focus({ preventScroll: true }), 400);
}));

/* ---------- email gate ---------- */

// The same two fields appear under the cover and in the closing section; either one sends the lead.
const leadForms = [
  { form: $("fe"), company: $("co"), email: $("em"), error: $("erE"), button: $("stSend") },
  { form: $("fe2"), company: $("co2"), email: $("em2"), error: $("erE2"), button: $("flSend") },
];

for (const f of leadForms) {
  // What is typed in one copy shows in the other, so nothing has to be entered twice.
  for (const key of ["company", "email"]) {
    f[key].addEventListener("input", () => leadForms.forEach((o) => { if (o !== f) o[key].value = f[key].value; }));
  }
  f.form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    // The company name is typed here, not taken from the site, so it still identifies the
    // business when the website address was mistyped.
    const who = readLead(f);
    if (!who) return;
    leadForms.forEach((o) => { o.button.disabled = true; });
    try {
      const res = await api("/api/lead", { id: current.id, ...who, name: visitor });
      const format = (current.magnet.formatLabel || "lead magnet").toLowerCase();
      const title = `Your ${format} is being written`;
      const msg = res.emailDelivery
        ? `We're sending the link to ${who.email}. It takes a few minutes to write; you can also open it here.`
        : "It takes a minute or two to write. Open it here and it will appear as soon as it's ready.";
      const next = `${ROOT}services/?lead=${encodeURIComponent(current.id)}`;
      $("stDoneTitle").textContent = $("fdTitle").textContent = title;
      $("stDoneMsg").textContent = $("fdMsg").textContent = msg;
      $("stOpen").href = $("fdOpen").href = res.link;
      $("stNext").href = $("fdNext").href = next;
      $("stGate").hidden = true;
      $("stDone").hidden = false;
      closing("finalDone");
    } catch (err) {
      f.error.textContent = err.message;
    } finally {
      leadForms.forEach((o) => { o.button.disabled = false; });
    }
  });
}

/* ---------- leak calculator ---------- */

const fmt = (n) => n.toLocaleString("en-US");
function leak() {
  const v = Math.max(0, Math.round(+$("cv").value || 0));
  const q = Math.min(v, Math.max(0, Math.round(+$("ci").value || 0)));
  const r = +$("cr").value, gone = v - q, add = Math.round((gone * r) / 100);
  $("crv").textContent = r + "%";
  $("cLeave").textContent = fmt(gone);
  $("cAdd").textContent = fmt(add);
  $("cYear").textContent = `That’s about ${fmt(add * 12)} people a year you could keep in touch with, instead of losing them.`;
}
["cv", "ci", "cr"].forEach((id) => $(id).addEventListener("input", leak));
leak();
