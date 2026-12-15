// Online version of a generated lead magnet: /m/?id=<code>

import { $, esc, api, renderCover, readLead, ROOT } from "./shared.js";

const id = new URLSearchParams(location.search).get("id") || "";
const ASK_AGAIN = 4000; // while someone else is writing it: how often to ask, and when to stop
const STOP_AFTER = 5 * 60_000;
const show = (name) => ["mWait", "mGate", "mDoc"].forEach((k) => { $(k).hidden = k !== name; });

function draw({ brand, magnet, full, mode }) {
  const format = magnet.formatLabel || "Lead magnet";
  document.title = `${magnet.title} | ${brand.name}`;
  renderCover($("mCover"), brand, magnet);
  $("mTag").textContent = `${format} · ${brand.name}`;
  $("mTitle").textContent = magnet.title;
  $("mIntro").textContent = full.intro;
  const checklist = magnet.format === "checklist";
  $("mSections").innerHTML = full.sections
    .map((s) => `<h2>${esc(s.heading)}</h2>${s.body ? `<p>${esc(s.body)}</p>` : ""}${s.items.length ? `<ul class="${checklist ? "ticks" : ""}">${s.items.map((i) => `<li><span>${esc(i)}</span></li>`).join("")}</ul>` : ""}`)
    .join("");
  $("mNext").hidden = !full.next_step.heading;
  $("mNext").innerHTML = `<h2>${esc(full.next_step.heading)}</h2><p>${esc(full.next_step.body)}</p>`;
  $("mSource").textContent = mode === "static"
    ? `Sample outline: this preview did not read ${brand.domain}. The live version writes it from your website.`
    : `Generated from the public content of ${brand.domain}. Review it before you publish.`;
  $("mUpsell").href = `${ROOT}services/?lead=${encodeURIComponent(id)}&add=A`;
  show("mDoc");
}

async function open() {
  show("mWait");
  let data;
  try {
    data = await api(`/api/magnet?id=${encodeURIComponent(id)}`);
  } catch (err) {
    $("mWaitTitle").textContent = "We couldn't find that lead magnet";
    $("mWaitMsg").innerHTML = `The link may be incomplete. <a href="${ROOT}">Build a new one</a>; it takes about a minute.`;
    return;
  }
  if (!data.unlocked) return show("mGate");
  $("mWaitTitle").textContent = `Writing “${data.magnet.title}”…`;
  $("mWaitMsg").textContent = "The full version takes a minute or two the first time. Keep this page open.";
  try {
    // Asking for the full version also starts the writing if nobody has started it yet.
    const ask = () => api(`/api/magnet?id=${encodeURIComponent(id)}&full=1`);
    const started = Date.now();
    data = await ask();
    while (!data.full) {
      if (Date.now() - started > STOP_AFTER) throw new Error("This is taking longer than usual.");
      await new Promise((r) => setTimeout(r, ASK_AGAIN));
      data = await ask();
    }
    draw(data);
  } catch (err) {
    $("mWaitTitle").textContent = "Still working on it";
    $("mWaitMsg").innerHTML = `${esc(err.message)} <a href="">Reload this page</a> in a minute.`;
  }
}

$("mForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const who = readLead({ name: $("mName"), company: $("mCompany"), email: $("mEmail"), error: $("mErr") });
  if (!who) return;
  $("mSend").disabled = true;
  try {
    await api("/api/lead", { id, ...who });
    await open();
  } catch (err) {
    $("mErr").textContent = err.message;
  } finally {
    $("mSend").disabled = false;
  }
});
$("mPrint").addEventListener("click", () => window.print());

open();
