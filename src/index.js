// Lead Machine Worker. Static pages are served from ./public by Workers Static Assets;
// this file handles everything under /api/, and the queue that writes the full lead magnets.
//
//   POST /api/generate         read a website and design its lead magnet (the free 60-second preview)
//   POST /api/lead             save the visitor's email and queue the writing of the full version
//   GET  /api/magnet?id=       a generated lead magnet (full content only after an email was left)
//   GET  /api/config           public settings and the price list for the pages
//   POST /api/checkout         create a Stripe Checkout Session for the picked services
//   POST /api/stripe/webhook   Stripe tells us a payment went through
//   POST /api/apply            managed-ads application, scored and routed

import { aiEnabled, designMagnet, writeFull, tidyDesign, tidyFull, FORMATS } from "./ai.js";
import { designFallback, fullFallback } from "./fallback.js";
import { normalizeUrl, domainOf, readSite, normalizeHex } from "./site.js";
import { store, newId } from "./store.js";
import { publicCatalog, buildOrder } from "./catalog.js";
import { verifyTurnstile, brevoUpsert, sendDeliveryEmail, createCheckout, verifyStripeEvent } from "./services.js";

const DAY = 86_400_000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** One line of visitor text: collapsed spaces, trimmed, cut to a sane length. */
const field = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** "Pat Lee Example" -> Brevo's FIRSTNAME "Pat", LASTNAME "Lee Example". */
const nameParts = (name) => {
  const [first, ...rest] = name.split(" ");
  return { FIRSTNAME: first, LASTNAME: rest.join(" ") };
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const fail = (status, code, message) => json({ error: { code, message } }, status);
const num = (v, fallback) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : fallback);

async function readJson(request, limit = 20_000) {
  const raw = await request.text();
  if (raw.length > limit) return null;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

async function sha(text) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...d.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Browsers send Origin on POST; reject posts that come from another site. */
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

/* ---------- /api/generate ---------- */

async function generate(request, env) {
  const body = await readJson(request);
  if (!body) return fail(400, "bad_request", "Something went wrong. Please try again.");
  const url = normalizeUrl(body.url);
  if (!url) return fail(400, "bad_url", "Please enter your website address, like yourbusiness.com.");
  if (body.consent !== true) return fail(400, "consent", "Please confirm that you own or represent this website.");

  const ip = request.headers.get("cf-connecting-ip") || "";
  if (!(await verifyTurnstile(env, body.turnstileToken, ip)))
    return fail(403, "bot_check", "We couldn't verify your browser. Please refresh the page and try again.");

  const db = store(env);
  const now = Date.now();
  const ipHash = await sha(`${ip}|${env.IP_SALT || "lead-machine"}`);
  const domain = domainOf(url);
  const id = newId("lm");

  if ((await db.countSince(now - DAY, ipHash)) >= num(env.MAX_PER_IP_PER_DAY, 5))
    return fail(429, "limit", "You've reached today's limit for free previews. Please come back tomorrow.");

  // The same site within the cache window reuses the earlier result instead of paying for a new one.
  const earlier = await db.latestForDomain(domain, now - num(env.CACHE_DAYS, 30) * DAY);
  if (earlier) {
    await db.saveMagnet({ id, domain, url: earlier.url, brand: earlier.brand, magnet: earlier.magnet, mode: "ai", ip_hash: ipHash, created_at: now });
    await db.logEvent("cover_generated", id, { domain, reused: true });
    return json({ id, brand: earlier.brand, magnet: earlier.magnet, mode: "ai" });
  }

  if ((await db.countSince(now - DAY)) >= num(env.MAX_PER_DAY, 300)) {
    console.error("daily generation limit reached: free previews are paused until tomorrow");
    return fail(503, "paused", "Free previews are paused for today because of high demand. Please try again tomorrow.");
  }

  let site;
  try {
    site = await readSite(url);
  } catch (err) {
    console.warn(`could not read ${domain}: ${err.message}`);
    await db.logEvent("site_unreadable", null, { domain });
    return fail(422, "unreadable", "We couldn't read that website. Check the address, or try your homepage.");
  }

  let design, mode;
  if (aiEnabled(env)) {
    try {
      design = tidyDesign((await designMagnet(env, site)).data);
      mode = "ai";
    } catch (err) {
      console.error(`${err.message} (${domain}); using the rule-based fallback`);
      design = tidyDesign(designFallback(site));
      mode = "fallback";
    }
  } else {
    design = tidyDesign(designFallback(site));
    mode = "demo";
  }
  if (!design.magnet.title || !design.magnet.chapters.length) {
    design = tidyDesign(designFallback(site));
    mode = mode === "ai" ? "fallback" : mode;
  }

  const brand = {
    ...design.brand,
    name: design.brand.name || domain,
    domain,
    color: normalizeHex(site.color),
    accent: normalizeHex(site.accent),
    logo: site.logo,
  };
  await db.saveMagnet({ id, domain, url: site.url, brand, magnet: design.magnet, mode, ip_hash: ipHash, created_at: now });
  await db.logEvent("cover_generated", id, { domain, mode });
  return json({ id, brand, magnet: design.magnet, mode });
}

/* ---------- full version ---------- */

// Writing can take longer than the 30 seconds Cloudflare allows after a response, so /api/lead hands
// it to a queue. The queue also runs it again when something fails or a run is cut off.
// A visitor who opens the page before the queue gets to it starts the writing too. Whoever starts
// first claims it in the database, so the same lead magnet is not written (and paid for) twice.

// A claim older than this belongs to a run that was cut off. The slowest real run reads the website
// (15 seconds) and asks Claude twice (50 seconds each).
const CLAIM_MS = 3 * 60_000;
// From this delivery on, the queue settles for the outline when Claude fails. It has to stay below
// the number of deliveries wrangler.jsonc allows (max_retries + 1).
const LAST_CLAUDE_TRY = 3;

/**
 * The full version, written now if nobody has. Returns null while another run is writing it.
 * When Claude fails: with `settle` the outline is saved instead, otherwise this throws.
 */
async function ensureFull(env, row, { settle }) {
  if (row.full) return row.full;
  const db = store(env);
  const now = Date.now();
  if (!(await db.claimWriting(row.id, now, now - CLAIM_MS))) return (await db.getMagnet(row.id)).full;
  try {
    let full = null;
    if (aiEnabled(env)) {
      // The page text was not kept, so read the site again for the writer (best effort).
      const site = await readSite(new URL(row.url)).catch(() => null);
      try {
        full = tidyFull((await writeFull(env, { brand: row.brand, magnet: row.magnet, site })).data);
        if (!full.sections.length) throw new Error("claude: no sections");
      } catch (err) {
        if (!settle) throw err;
        console.error(`${err.message} (full version, ${row.domain}); using the outline`);
        full = null;
      }
    }
    full ||= tidyFull(fullFallback(row.brand, row.magnet));
    await db.setFull(row.id, full);
    return full;
  } catch (err) {
    await db.releaseWriting(row.id).catch(() => {}); // let the next try start right away
    throw err;
  }
}

/** Writes the full version if needed and emails the link. Returns false if it should run again later. */
async function writeAndEmail(env, { id, origin }, { settle }) {
  const db = store(env);
  const row = await db.getMagnet(id);
  if (!row?.email) return true;
  if (!(await ensureFull(env, row, { settle }))) return false;
  if (row.sent_at) return true;
  const sent = await sendDeliveryEmail(env, {
    email: row.email,
    name: row.name,
    title: row.magnet.title,
    formatLabel: row.magnet.formatLabel || FORMATS[row.magnet.format] || "lead magnet",
    link: `${origin}/m/?id=${id}`,
  });
  if (sent === "ok") await db.setSent(id, Date.now());
  else if (sent !== "not_configured") throw new Error(`delivery email: ${sent}`);
  return true;
}

/** Queue consumer. A message that is not finished comes back after the retry_delay in wrangler.jsonc. */
async function writeFromQueue(batch, env) {
  for (const message of batch.messages) {
    try {
      const done = await writeAndEmail(env, message.body, { settle: message.attempts >= LAST_CLAUDE_TRY });
      if (done) message.ack();
      else message.retry();
    } catch (err) {
      console.error(`writing ${message.body?.id}, try ${message.attempts}: ${err?.message || err}`);
      message.retry();
    }
  }
}

/** Queues the writing. If that is not possible, does it in the background as far as time allows. */
async function startWriting(env, ctx, job) {
  if (env.WRITE_QUEUE) {
    try {
      await env.WRITE_QUEUE.send(job);
      return;
    } catch (err) {
      console.error(`could not queue ${job.id}: ${err?.message || err}`);
    }
  }
  ctx.waitUntil(writeAndEmail(env, job, { settle: true }).catch((err) => console.error(`writing ${job.id}: ${err?.message || err}`)));
}

/* ---------- /api/lead ---------- */

async function lead(request, env, ctx) {
  const body = await readJson(request);
  const email = String(body?.email || "").trim().toLowerCase();
  const name = field(body?.name, 100), company = field(body?.company, 120);
  if (!name || !company) return fail(400, "incomplete", "Please enter your name and company name.");
  if (!body?.id || !EMAIL.test(email) || email.length > 200) return fail(400, "bad_email", "Please enter a valid email address.");
  const db = store(env);
  const row = await db.getMagnet(String(body.id));
  if (!row) return fail(404, "not_found", "We couldn't find that preview. Please generate it again.");

  await db.setLead(row.id, { email, name, company }, Date.now());
  await db.logEvent("lead", row.id, { domain: row.domain });
  const origin = new URL(request.url).origin;
  ctx.waitUntil(brevoUpsert(env, email, { ...nameParts(name), COMPANY: company, LM_ID: row.id, LM_TITLE: row.magnet.title, LM_DOMAIN: row.domain, LM_STAGE: "lead" }));
  await startWriting(env, ctx, { id: row.id, origin });
  return json({ ok: true, link: `/m/?id=${row.id}`, emailDelivery: Boolean(env.BREVO_API_KEY && env.BREVO_SENDER_EMAIL) });
}

/* ---------- /api/magnet ---------- */

async function magnet(request, env) {
  const q = new URL(request.url).searchParams;
  const id = q.get("id") || "";
  const db = store(env);
  const row = /^lm_[a-z0-9]{10,}$/.test(id) ? await db.getMagnet(id) : null;
  if (!row) return fail(404, "not_found", "We couldn't find that lead magnet.");
  const out = {
    id: row.id,
    brand: row.brand,
    magnet: row.magnet,
    unlocked: Boolean(row.email),
    purchased: await db.paidItems(row.id),
    delivered: Boolean(row.delivered_at),
  };
  if (q.get("full") === "1" && row.email) {
    const full = await ensureFull(env, row, { settle: true });
    if (full) out.full = full;
    else out.writing = true; // someone else is on it: the page asks again in a few seconds
  }
  return json(out);
}

/* ---------- /api/checkout and the Stripe webhook ---------- */

async function checkout(request, env) {
  const body = await readJson(request);
  if (!body) return fail(400, "bad_request", "Something went wrong. Please try again.");
  const db = store(env);
  const row = body.lead ? await db.getMagnet(String(body.lead)) : null;
  const order = buildOrder(body.items, {
    delivered: Boolean(row?.delivered_at),
    purchased: row ? await db.paidItems(row.id) : [],
  });
  if (!order.lines.length) return fail(400, "empty", "Please choose at least one service.");
  if (!env.STRIPE_SECRET_KEY)
    return fail(503, "checkout_unavailable", "Online checkout isn't open yet. Call (888) 892-3456 and we'll get you started.");

  const orderId = newId("ord");
  const email = EMAIL.test(String(body.email || "")) ? String(body.email).toLowerCase() : row?.email || null;
  await db.saveOrder({ id: orderId, magnet_id: row?.id || null, email, items: order.lines.map((l) => l.code), amount: order.total, status: "pending", created_at: Date.now() });
  try {
    const url = await createCheckout(env, {
      orderId,
      lines: order.lines,
      email,
      magnetId: row?.id,
      origin: new URL(request.url).origin,
      back: `/services/${row ? `?lead=${row.id}` : ""}`,
    });
    await db.logEvent("checkout_started", row?.id, { order: orderId, amount: order.total });
    return json({ url });
  } catch (err) {
    console.error(err.message);
    return fail(502, "checkout_failed", "We couldn't start checkout. Please try again, or call (888) 892-3456.");
  }
}

async function stripeWebhook(request, env, ctx) {
  const raw = await request.text();
  const event = await verifyStripeEvent(env, raw, request.headers.get("stripe-signature"));
  if (!event) return fail(400, "bad_signature", "Signature check failed.");
  if (event.type === "checkout.session.completed" && event.data?.object?.payment_status !== "unpaid") {
    const s = event.data.object;
    const db = store(env);
    const order = s.client_reference_id ? await db.getOrder(s.client_reference_id) : null;
    if (order && order.status !== "paid") {
      const email = s.customer_details?.email?.toLowerCase() || order.email;
      await db.markPaid(order.id, email, Date.now());
      await db.logEvent("purchase", order.magnet_id, { order: order.id, amount: order.amount, items: order.items });
      // The offer codes let Brevo skip the follow-up emails for things already bought.
      if (email) ctx.waitUntil(brevoUpsert(env, email, { LM_STAGE: "buyer", LM_OFFERS: order.items.join(",") }));
    }
  }
  return json({ received: true });
}

/* ---------- /api/apply ---------- */

const BUDGETS = ["under_1500", "1500_3000", "3000_10000", "over_10000"];
async function apply(request, env, ctx) {
  const body = await readJson(request);
  if (!body) return fail(400, "bad_request", "Something went wrong. Please try again.");
  const a = {
    name: field(body.name, 100),
    email: field(body.email, 200).toLowerCase(),
    phone: field(body.phone, 40),
    company: field(body.company, 120),
    website: field(body.website, 200),
    industry: field(body.industry, 100),
    area: field(body.area, 200),
    budget: BUDGETS.includes(body.budget) ? body.budget : "",
    ads_now: field(body.ads_now, 40),
    tracking: field(body.tracking, 40),
    follow_up: field(body.follow_up, 300),
    start: field(body.start, 40),
    lost_leads: field(body.lost_leads, 1500),
  };
  const missing = ["name", "email", "company", "website", "budget", "lost_leads"].filter((k) => !a[k]);
  if (missing.length || !EMAIL.test(a.email)) return fail(400, "incomplete", "Please fill in the required fields with a valid email.");

  // Draft routing rules, pending NTD sign-off: the budget decides fit; a vague answer to the key
  // question or no service area goes to a strategist to judge.
  let result = "qualified";
  if (a.budget === "under_1500") result = "not_yet";
  else if (a.lost_leads.length < 25 || !a.area) result = "review";

  const db = store(env);
  const lead = body.lead ? await db.getMagnet(String(body.lead)) : null;
  const id = newId("app");
  await db.saveApplication({ id, magnet_id: lead?.id || null, email: a.email, answers: a, result, created_at: Date.now() });
  await db.logEvent("application", lead?.id, { result, budget: a.budget });
  ctx.waitUntil(brevoUpsert(env, a.email, { ...nameParts(a.name), COMPANY: a.company, LM_STAGE: "applicant", LM_APPLICATION: result }));
  return json({ result, bookingUrl: result === "qualified" ? env.BOOKING_URL || "" : "" });
}

/* ---------- router ---------- */

const ROUTES = {
  "POST /api/generate": generate,
  "POST /api/lead": lead,
  "GET /api/magnet": magnet,
  "POST /api/checkout": checkout,
  "POST /api/stripe/webhook": stripeWebhook,
  "POST /api/apply": apply,
  "GET /api/config": (_req, env) =>
    json({
      turnstileSiteKey: env.TURNSTILE_SITE_KEY || "",
      checkout: Boolean(env.STRIPE_SECRET_KEY),
      catalog: publicCatalog(),
    }),
};

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

    const handler = ROUTES[`${request.method} ${pathname}`];
    if (!handler) return fail(404, "not_found", "Not found.");
    if (request.method === "POST" && pathname !== "/api/stripe/webhook" && !sameOrigin(request))
      return fail(403, "forbidden", "Cross-site requests are not allowed.");
    try {
      return await handler(request, env, ctx);
    } catch (err) {
      console.error(`${request.method} ${pathname}: ${err?.stack || err}`);
      return fail(500, "server_error", "Something went wrong on our side. Please try again in a moment.");
    }
  },
  queue: writeFromQueue,
};
