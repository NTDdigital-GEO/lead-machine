// Products and prices for the self-checkout services page.
// Prices are in US cents and are DRAFT values pending NTD sign-off: change them here only;
// the services page and Stripe checkout both read from this file.

export const ITEMS = {
  A: {
    name: "Lead magnet design upgrade",
    stage: "magnet",
    price: 19900,
    delivery: "2 business days",
    blurb: "A designer rebuilds your lead magnet in your brand: layout, images and logo, plus an editable Canva file.",
  },
  B1: {
    name: "Landing page design",
    stage: "page",
    price: 29900,
    delivery: "1 business day",
    blurb: "A high-converting page for your lead magnet, delivered as HTML with the form and thank-you page. Reviewed by our team before you get it.",
  },
  B2: {
    name: "Landing page build and launch",
    stage: "page",
    price: 39900,
    delivery: "2 business days",
    requires: "B1",
    blurb: "We put the page live on your domain or a subdomain and connect the form, your email platform and tracking.",
  },
  C1: {
    name: "Follow-up email copy",
    stage: "emails",
    price: 19900,
    delivery: "1 business day",
    blurb: "Five follow-up emails: subject lines, preview text, body copy and calls to action.",
  },
  C2: {
    name: "Email setup",
    stage: "emails",
    price: 29900,
    delivery: "2 business days",
    requires: "C1",
    blurb: "We load the emails into your email platform, set up the automation and send test emails.",
  },
};

export const BUNDLES = {
  LAUNCH: {
    name: "72-Hour Launch",
    price: 79900,
    delivery: "72 hours",
    includes: ["A", "B1", "B2", "C1", "C2"],
    blurb: "Everything above, built and switched on in 72 hours, with our money-back guarantee.",
  },
  PRO: {
    name: "72-Hour Launch Pro",
    price: 149700,
    delivery: "72 hours",
    includes: ["A", "B1", "B2", "C1", "C2"],
    blurb: "The full launch plus an interactive lead magnet, an A/B headline test, conversion tracking and a 30-day review.",
  },
};

export const ADDONS = {
  ZH: {
    name: "Chinese version of the lead magnet and landing page",
    price: 19900,
    blurb: "For businesses that also serve Chinese-speaking customers. Written natively, not translated.",
  },
};

// Shown only once a Lead Machine has been delivered.
export const AFTER = {
  KIT: {
    name: "Ads Launch Kit",
    price: 69900,
    delivery: "5 business days",
    blurb: "We build your first Google or Meta campaign and conversion tracking once. You run it and pay for the ads yourself; we check in after 30 days.",
  },
};

export const MAINTENANCE = { name: "Maintenance and optimization", price: 19900, per: "month" };

export function publicCatalog() {
  return { items: ITEMS, bundles: BUNDLES, addons: ADDONS, after: AFTER, maintenance: MAINTENANCE };
}

/**
 * Turn the codes a visitor picked into the order we will charge for.
 * Applies the same rules as the page, so a tampered request cannot skip them.
 * `purchased` lists the codes this customer already paid for: those pieces and packages are left
 * out of the order. Add-ons and the ads kit are not checked; the page offers them again too.
 */
export function buildOrder(codes, { delivered = false, purchased = [] } = {}) {
  const want = new Set((Array.isArray(codes) ? codes : []).map((c) => String(c).toUpperCase()));
  const lines = [];
  const add = (code, def) => lines.push({ code, name: def.name, amount: def.price });

  // A package covers all of its pieces, and a second package is not sold on top of it.
  const ownsBundle = purchased.some((c) => BUNDLES[c]);
  const owned = new Set(purchased.flatMap((c) => [c, ...(BUNDLES[c]?.includes || [])]));

  const bundle = ownsBundle ? null : want.has("PRO") ? "PRO" : want.has("LAUNCH") ? "LAUNCH" : null;
  if (bundle) {
    add(bundle, BUNDLES[bundle]);
  } else {
    for (const code of Object.keys(ITEMS)) {
      if (!want.has(code)) continue;
      const need = ITEMS[code].requires;
      if (need && !want.has(need)) want.add(need);
    }
    for (const code of Object.keys(ITEMS)) if (want.has(code) && !owned.has(code)) add(code, ITEMS[code]);
  }
  for (const code of Object.keys(ADDONS)) if (want.has(code) && lines.length) add(code, ADDONS[code]);
  if (want.has("KIT") && delivered) add("KIT", AFTER.KIT);

  return { lines, total: lines.reduce((n, l) => n + l.amount, 0) };
}
