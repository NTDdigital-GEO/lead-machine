// Services page: pick pieces or a package, then check out on Stripe.
// Opened from an email as /services/?lead=<code>&add=B1 the page knows whose lead magnet it is,
// what they already bought, and pre-selects the recommended piece.

import { $, esc, money, api, loadConfig, renderCover, ROOT } from "./shared.js";

const q = new URLSearchParams(location.search);
const leadId = q.get("lead") || "";
const STAGES = [
  ["magnet", "Lead magnet", "Free version done by AI; this makes it yours."],
  ["page", "Landing page", "Where people sign up to get it."],
  ["emails", "Follow-up emails", "What they receive after they sign up."],
];

let cat = null;
let lead = null; // { brand, magnet, purchased, delivered }
const picked = new Set();

const bundle = () => (picked.has("PRO") ? "PRO" : picked.has("LAUNCH") ? "LAUNCH" : null);
const owned = (code) => {
  const have = lead?.purchased || [];
  return have.includes(code) || ((have.includes("LAUNCH") || have.includes("PRO")) && cat.bundles.LAUNCH.includes.includes(code));
};
const ownsBundle = () => (lead?.purchased || []).some((c) => c === "LAUNCH" || c === "PRO");
const live = () => Boolean(lead?.delivered) || q.get("stage") === "live";

/* ---------- selection rules ---------- */

function toggle(code) {
  if (cat.bundles[code]) {
    const on = picked.has(code);
    for (const c of [...picked]) if (cat.items[c] || cat.bundles[c]) picked.delete(c);
    if (!on) picked.add(code);
  } else if (cat.items[code]) {
    if (bundle()) return;
    if (picked.has(code)) {
      picked.delete(code);
      // Removing a piece also removes whatever depends on it.
      for (const [c, it] of Object.entries(cat.items)) if (it.requires === code) picked.delete(c);
    } else {
      picked.add(code);
      const need = cat.items[code].requires;
      if (need && !owned(need)) picked.add(need);
    }
  } else {
    picked.has(code) ? picked.delete(code) : picked.add(code);
  }
  if (![...picked].some((c) => cat.items[c] || cat.bundles[c])) picked.delete("ZH");
  draw();
}

function order() {
  const lines = [];
  const b = bundle();
  if (b) lines.push([b, cat.bundles[b]]);
  else for (const [c, it] of Object.entries(cat.items)) if (picked.has(c)) lines.push([c, it]);
  if (picked.has("ZH") && lines.length) lines.push(["ZH", cat.addons.ZH]);
  if (picked.has("KIT") && live()) lines.push(["KIT", cat.after.KIT]);
  return { lines, total: lines.reduce((n, [, it]) => n + it.price, 0) };
}

/* ---------- drawing ---------- */

function card(code, it) {
  const have = owned(code), inBundle = Boolean(bundle()), on = picked.has(code);
  const state = have ? "Purchased" : inBundle ? "Included in your package" : on ? "Added ✓ (remove)" : "Add";
  const need = it.requires && !owned(it.requires) ? `<span class="need">Needs ${esc(cat.items[it.requires].name.toLowerCase())}; we add it for you</span>` : "";
  return `<div class="svc${on ? " on" : ""}${have ? " own" : ""}">
    <h3>${esc(it.name)}</h3><p>${esc(it.blurb)}</p>${need}
    <div class="meta"><span class="amt">${money(it.price)}</span><span class="when">Ready in ${esc(it.delivery)}</span></div>
    <button class="btn compact ${on ? "" : "ghost"}" type="button" data-code="${code}" aria-pressed="${on}"${have || inBundle ? " disabled" : ""}>${state}</button>
  </div>`;
}

function draw() {
  const b = bundle();
  const single = Object.values(cat.items).reduce((n, it) => n + it.price, 0);

  $("saveLine").textContent = `Bought one by one, the five pieces come to ${money(single)}. The 72-Hour Launch includes all of them for ${money(cat.bundles.LAUNCH.price)}.`;
  const extras = { LAUNCH: ["Lead magnet redesigned in your brand", "Landing page and thank-you page, built and live", "5 follow-up emails, written and loaded", "Mobile testing and 1 round of revisions"], PRO: ["Everything in 72-Hour Launch", "Interactive quiz or calculator lead magnet", "A/B headline test on your landing page", "Meta and Google conversion tracking", "2 rounds of revisions and a 30-day check-in"] };
  $("bundles").innerHTML = Object.entries(cat.bundles)
    .map(([code, it]) => {
      const on = b === code;
      return `<div class="tier${code === "PRO" ? " pro" : ""}${on ? " on" : ""}">
        <h3>${esc(it.name)}</h3>
        <div class="price">${code === "LAUNCH" ? `<s>${money(single)}</s>` : ""}${money(it.price)} <small>one-time</small></div>
        <ul>${extras[code].map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        <button class="btn ${on ? "" : "ghost"}" type="button" data-code="${code}" aria-pressed="${on}"${ownsBundle() ? " disabled" : ""}>${ownsBundle() ? "Purchased" : on ? "Selected ✓ (remove)" : `Choose ${esc(it.name)}`}</button>
      </div>`;
    })
    .join("");

  $("stages").innerHTML = STAGES.map(([key, title, note]) => {
    const cards = Object.entries(cat.items).filter(([, it]) => it.stage === key).map(([c, it]) => card(c, it)).join("");
    return `<div class="stage-h"><h3>${title}</h3><span>${note}</span></div><div class="svc-grid">${cards}</div>`;
  }).join("");

  // Progress: a stage is done when its last piece is owned.
  const done = { magnet: Boolean(lead), page: owned("B2"), emails: owned("C2"), launch: live(), traffic: false };
  let marked = false;
  document.querySelectorAll("#track li").forEach((li) => {
    const d = done[li.dataset.stage];
    li.className = d ? "done" : !marked ? "now" : "";
    if (!d) marked = true;
  });

  $("after").hidden = !live();
  $("afterTeaser").hidden = live();
  if (live()) {
    const kit = cat.after.KIT, on = picked.has("KIT");
    $("afterGrid").innerHTML = `
      <div class="svc${on ? " on" : ""}"><h3>${esc(kit.name)}</h3><p>${esc(kit.blurb)}</p>
        <div class="meta"><span class="amt">${money(kit.price)}</span><span class="when">Ready in ${esc(kit.delivery)}</span></div>
        <button class="btn compact ${on ? "" : "ghost"}" type="button" data-code="KIT" aria-pressed="${on}">${on ? "Added ✓ (remove)" : "Add"}</button></div>
      <div class="svc"><h3>${esc(cat.maintenance.name)}</h3><p>Monthly content updates, A/B tests and a results report, so your Lead Machine keeps improving.</p>
        <div class="meta"><span class="amt">${money(cat.maintenance.price)}<small style="font:600 14px Inter,sans-serif;color:var(--mut)"> / ${esc(cat.maintenance.per)}</small></span></div>
        <a class="btn compact ghost" href="tel:+18888923456">Call to add: (888) 892-3456</a></div>
      <div class="svc"><h3>Lead Machine Ads</h3><p>Hand the ads to our team: weekly optimization, call and conversion tracking, and a monthly review of which leads became customers.</p>
        <div class="meta"><span class="when">Quoted by proposal</span></div>
        <a class="btn compact ghost" href="${ROOT}apply/${leadId ? `?lead=${encodeURIComponent(leadId)}` : ""}">Apply for managed ads</a></div>`;
  }

  // Order summary
  const { lines, total } = order();
  $("cartLines").innerHTML = lines.map(([, it]) => `<li><span>${esc(it.name)}</span><span>${money(it.price)}</span></li>`).join("");
  $("cartEmpty").hidden = lines.length > 0;
  $("cartTotal").textContent = money(total);
  $("pay").disabled = !lines.length;

  const piecesTotal = lines.filter(([c]) => cat.items[c]).reduce((n, [, it]) => n + it.price, 0);
  const nudge = !b && piecesTotal >= cat.bundles.LAUNCH.price;
  $("nudge").hidden = !nudge;
  if (nudge) $("nudge").innerHTML = `Your picks come to ${money(piecesTotal)}. The 72-Hour Launch includes all five pieces, built and switched on, for ${money(cat.bundles.LAUNCH.price)}.<br><button class="btn compact" type="button" data-code="LAUNCH">Switch to the 72-Hour Launch</button>`;

  const hasCore = lines.some(([c]) => cat.items[c] || cat.bundles[c]);
  const zh = cat.addons.ZH;
  $("addons").innerHTML =
    (b === "LAUNCH" ? `<label class="addon"><input type="checkbox" data-code="PRO"><span><b>Upgrade to Launch Pro: ${money(cat.bundles.PRO.price)} instead of ${money(cat.bundles.LAUNCH.price)}</b>Adds an interactive lead magnet, an A/B headline test, tracking setup and a 30-day review.</span></label>` : "") +
    (hasCore ? `<label class="addon" style="margin-top:8px"><input type="checkbox" data-code="ZH"${picked.has("ZH") ? " checked" : ""}><span><b>Add a Chinese version: ${money(zh.price)}</b>${esc(zh.blurb)}</span></label>` : "");
}

/* ---------- events ---------- */

document.addEventListener("click", (ev) => {
  const btn = ev.target.closest("button[data-code]");
  if (btn && !btn.disabled) toggle(btn.dataset.code);
});
$("addons").addEventListener("change", (ev) => {
  const box = ev.target.closest("input[data-code]");
  if (box) toggle(box.dataset.code);
});
$("pay").addEventListener("click", async () => {
  $("payErr").textContent = "";
  $("pay").disabled = true;
  try {
    const { url } = await api("/api/checkout", { lead: leadId || undefined, items: order().lines.map(([c]) => c) });
    location.href = url;
  } catch (err) {
    $("payErr").textContent = err.message;
    $("pay").disabled = false;
  }
});

/* ---------- start ---------- */

(async () => {
  const [cfg, mine] = await Promise.all([
    loadConfig(),
    leadId ? api(`/api/magnet?id=${encodeURIComponent(leadId)}`).catch(() => null) : null,
  ]);
  cat = cfg.catalog;
  lead = mine;
  if (lead) {
    renderCover($("forCover"), lead.brand, lead.magnet);
    $("forName").textContent = `For ${lead.brand.name}`;
    $("forTitle").textContent = `Your lead magnet: ${lead.magnet.title}`;
    $("forBox").hidden = false;
    document.querySelectorAll("[data-apply]").forEach((a) => { a.href = `${ROOT}apply/?lead=${encodeURIComponent(leadId)}`; });
  }
  $("paid").hidden = !q.get("paid");
  // Pre-select what the email or the landing page recommended.
  for (const code of (q.get("add") || "").toUpperCase().split(",").filter(Boolean)) {
    const known = cat.items[code] || cat.bundles[code] || (code === "KIT" && live());
    if (known && !owned(code) && !picked.has(code) && !(cat.bundles[code] && ownsBundle())) toggle(code);
  }
  draw();
})().catch(() => {
  $("stages").innerHTML = `<p class="err">We couldn't load the services right now. Please refresh, or call (888) 892-3456.</p>`;
});
