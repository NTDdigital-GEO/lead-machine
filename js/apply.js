// Managed-ads application: send the answers, then show the next step for this applicant.

import { $, esc, api, ROOT } from "./shared.js";

const form = $("af");
const leadId = new URLSearchParams(location.search).get("lead") || "";
const servicesUrl = `${ROOT}services/${leadId ? `?lead=${encodeURIComponent(leadId)}` : ""}`;

const OUTCOMES = {
  qualified: (r) => ({
    title: "It looks like a fit. Let’s talk.",
    msg: "Next is a strategy call. We’ll go through last month’s leads with you and find where they’re slipping away. If you can, bring read-only access to your ad account and a list of last month’s leads, with which ones became customers.",
    cta: r.bookingUrl
      ? `<a class="btn" href="${esc(r.bookingUrl)}">Book My Strategy Call</a>`
      : `<p class="mut" style="margin:0">We’ll email you a link to book your call within 1 business day.</p>`,
  }),
  review: () => ({
    title: "Thanks. We’ve got your application.",
    msg: "A strategist will read it and reply within 1 business day, either with a link to book a call or a couple of questions.",
    cta: `<a class="btn ghost" href="${servicesUrl}">See services and pricing</a>`,
  }),
  not_yet: () => ({
    title: "Managed ads aren’t the right step yet",
    msg: "We take on managed campaigns from about $1,500 a month in ad spend. Below that, a better first step is to build your Lead Machine and run a simple campaign yourself. We can set that first campaign up for you.",
    cta: `<a class="btn" href="${servicesUrl}">See what fits your budget</a>`,
  }),
};

form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const missing = [...form.querySelectorAll("[required]")].find((el) => (el.type === "radio" ? !data[el.name] : !el.value.trim()));
  if (missing) {
    $("aErr").textContent = "Please fill in the fields marked with *.";
    missing.focus();
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email.trim())) {
    $("aErr").textContent = "Please enter a valid email address.";
    form.elements.email.focus();
    return;
  }
  $("aErr").textContent = "";
  $("aSend").disabled = true;
  try {
    const res = await api("/api/apply", { ...data, lead: leadId || undefined });
    const out = (OUTCOMES[res.result] || OUTCOMES.review)(res);
    if (res.demo) {
      // Static preview: there is no server, so be clear that nothing was submitted.
      $("aOutTitle").textContent = "Preview only: nothing was sent";
      $("aOutMsg").textContent = `This page is a design preview, so your application did not go anywhere. With these answers, the live version would show: “${out.title}” To apply now, call (888) 892-3456.`;
      $("aOutCta").innerHTML = `<a class="btn ghost" href="${servicesUrl}">See services and pricing</a>`;
    } else {
      $("aOutTitle").textContent = out.title;
      $("aOutMsg").textContent = out.msg;
      $("aOutCta").innerHTML = out.cta;
    }
    form.hidden = true;
    $("aOut").hidden = false;
    $("aOut").focus();
    $("aOut").scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (err) {
    $("aErr").textContent = err.message;
  } finally {
    $("aSend").disabled = false;
  }
});
