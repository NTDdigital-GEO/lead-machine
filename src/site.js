// Reads the visitor's website: the homepage plus a few inner pages (About, Services, Pricing),
// and pulls out the text, logo and brand colours. Only the address the visitor typed is read,
// and the page text is never stored: it is passed to the generator and dropped.

const UA = "Mozilla/5.0 (compatible; NTDLeadMachine/1.0; +https://www.ntddigital.com/)";
const MAX_HTML = 600_000;
const MAX_CSS = 300_000;

/* ---------- address checks ---------- */

export function isPublicHost(host) {
  const h = String(host || "").toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h)) return false; // also rejects IPv6 and single-label names
  if (/^\d+(\.\d+){3}$/.test(h)) return false; // IPv4 literal
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|invalid|onion)$/.test(h)) return false;
  return true;
}

/** Returns a URL for a public http(s) site, or null if the input is not one. */
export function normalizeUrl(input) {
  let s = String(input || "").trim();
  if (!s || s.length > 300) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "https://" + s;
  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== "80" && u.port !== "443") return null;
  if (!isPublicHost(u.hostname)) return null;
  u.hash = "";
  return u;
}

export const domainOf = (u) => u.hostname.toLowerCase().replace(/^www\./, "");

/* ---------- fetching ---------- */

async function fetchText(url, { timeout = 8000, max = MAX_HTML, accept = "text/html" } = {}) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: `${accept},*/*;q=0.5`, "Accept-Language": "en-US,en;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const final = new URL(res.url || url);
  if (!isPublicHost(final.hostname)) throw new Error("redirected to a non-public host");
  const type = res.headers.get("content-type") || "";
  if (!/text\/|xml|html|css/i.test(type)) throw new Error(`unexpected content type ${type}`);

  // Stop reading once we have enough; some pages are enormous.
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  while (size < max) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  reader.cancel().catch(() => {});
  const buf = new Uint8Array(Math.min(size, max));
  let off = 0;
  for (const c of chunks) {
    const part = c.subarray(0, Math.min(c.byteLength, buf.byteLength - off));
    buf.set(part, off);
    off += part.byteLength;
    if (off >= buf.byteLength) break;
  }
  return { text: new TextDecoder("utf-8", { fatal: false }).decode(buf), url: final };
}

/* ---------- HTML helpers ---------- */

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", copy: "©", reg: "®", trade: "™" };
export function decodeEntities(s) {
  return String(s)
    .replace(/&#(\d+);/g, (_, n) => safeChar(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => safeChar(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}
function safeChar(n) {
  try {
    return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : " ";
  } catch {
    return " ";
  }
}
const clean = (s) => decodeEntities(String(s || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? decodeEntities(m[1] ?? m[2] ?? m[3] ?? "").trim() : "";
}
function metaContent(html, key) {
  const re = new RegExp(`<meta\\b[^>]*\\b(?:name|property)\\s*=\\s*["']?${key}["']?[^>]*>`, "i");
  const tag = html.match(re);
  return tag ? attr(tag[0], "content") : "";
}
function absolute(href, base) {
  if (!href || /^(data|javascript|mailto|tel):/i.test(href)) return "";
  try {
    const u = new URL(href, base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
  } catch {
    return "";
  }
}

export function visibleText(html, limit) {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|br|header|footer|nav)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n");
  const text = decodeEntities(body.replace(/<[^>]*>/g, " "))
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
  return text.length > limit ? text.slice(0, limit) : text;
}

/* ---------- colours ---------- */

function toRgb(hex) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = ([r, g, b]) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
function hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, s, l];
}
/** A colour that can carry a cover: saturated enough and neither near-white nor near-black. */
function isBrandable(rgb) {
  const [, s, l] = hsl(rgb);
  return s >= 0.25 && l >= 0.12 && l <= 0.72;
}
export function normalizeHex(value) {
  const m = String(value || "").trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  return m ? toHex(toRgb(m[1])) : "";
}

/** Rank the colours used in a site's CSS and return up to two brand colours. */
export function pickColors(css, themeColor = "") {
  const score = new Map();
  const bump = (hex, n) => {
    const rgb = toRgb(hex);
    if (!isBrandable(rgb)) return;
    const key = toHex(rgb);
    score.set(key, (score.get(key) || 0) + n);
  };
  for (const m of css.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) bump(m[1], 1);
  for (const m of css.matchAll(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/gi)) {
    const rgb = [+m[1], +m[2], +m[3]];
    if (rgb.every((v) => v <= 255)) bump(toHex(rgb), 1);
  }
  // Colours named as the brand in CSS variables count for much more than incidental ones.
  for (const m of css.matchAll(/--[\w-]*(?:primary|brand|accent|main|theme)[\w-]*\s*:\s*#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) bump(m[1], 25);
  const theme = normalizeHex(themeColor);
  if (theme) bump(theme, 40);

  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
  const color = ranked[0] || "";
  const hue = color ? hsl(toRgb(color))[0] : 0;
  const accent = ranked.find((h) => h !== color && Math.min(Math.abs(hsl(toRgb(h))[0] - hue), 360 - Math.abs(hsl(toRgb(h))[0] - hue)) > 25) || "";
  return { color, accent };
}

/* ---------- extraction ---------- */

function findLogo(html, base) {
  // The header image is usually the horizontal wordmark; structured data often points at a square social image.
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/logo/i.test(tag)) continue;
    const src = attr(tag, "src") || attr(tag, "data-src") || attr(tag, "data-lazy-src");
    const u = absolute(src, base);
    if (u) return u;
  }
  const ld = html.match(/"logo"\s*:\s*(?:"([^"]+)"|\{[^}]*?"url"\s*:\s*"([^"]+)")/i);
  if (ld) {
    const u = absolute((ld[1] || ld[2]).replace(/\\\//g, "/"), base);
    if (u) return u;
  }
  for (const rel of ["apple-touch-icon", "icon"]) {
    for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
      if (new RegExp(`rel\\s*=\\s*["']?[^"'>]*\\b${rel}\\b`, "i").test(m[0])) {
        const u = absolute(attr(m[0], "href"), base);
        if (u) return u;
      }
    }
  }
  return "";
}

const INNER = /(about|our-story|who-we-are|services?|what-we-do|pricing|prices|rates|plans|menu|treatments?|practice-areas?|products?|solutions)/i;

function innerLinks(html, base, limit) {
  const seen = new Set();
  const picks = [];
  for (const m of html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = attr(m[0], "href");
    const u = absolute(href, base);
    if (!u) continue;
    const url = new URL(u);
    if (url.hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, "")) continue;
    if (url.pathname === "/" || url.pathname === base.pathname) continue;
    if (/\.(pdf|jpe?g|png|gif|webp|zip|mp4)$/i.test(url.pathname)) continue;
    if (!INNER.test(url.pathname) && !INNER.test(clean(m[1]))) continue;
    // One page per topic is enough: /services and /services/roofing count as the same topic.
    const topic = (url.pathname.match(INNER) || [clean(m[1]).toLowerCase()])[0].toLowerCase().replace(/s$/, "");
    if (seen.has(topic) || seen.has(url.pathname)) continue;
    seen.add(topic);
    seen.add(url.pathname);
    url.hash = "";
    url.search = "";
    picks.push({ url: url.href, depth: url.pathname.split("/").filter(Boolean).length });
  }
  return picks.sort((a, b) => a.depth - b.depth).slice(0, limit).map((p) => p.url);
}

function stylesheets(html, base, limit) {
  const out = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    if (!/rel\s*=\s*["']?[^"'>]*stylesheet/i.test(m[0])) continue;
    const u = absolute(attr(m[0], "href"), base);
    if (u && !/fonts\.googleapis|font-awesome|fontawesome|bootstrap(\.min)?\.css/i.test(u)) out.push(u);
    if (out.length >= limit) break;
  }
  return out;
}

export function extractPage(html, base) {
  const title = clean((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]);
  const headings = [...html.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)]
    .map((m) => clean(m[2]))
    .filter((t) => t && t.length < 160)
    .slice(0, 25);
  return {
    title,
    description: metaContent(html, "description") || metaContent(html, "og:description"),
    siteName: metaContent(html, "og:site_name") || metaContent(html, "application-name"),
    themeColor: metaContent(html, "theme-color"),
    headings,
    logo: findLogo(html, base),
    inlineCss: [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n") +
      [...html.matchAll(/\bstyle\s*=\s*"([^"]*)"/gi)].map((m) => m[1]).join(";"),
  };
}

/**
 * Read a site and return what the generator needs.
 * Throws if the homepage itself cannot be read; inner pages and stylesheets are best-effort.
 */
export async function readSite(url) {
  const home = await fetchText(url.href, { timeout: 9000 });
  const base = home.url;
  const page = extractPage(home.text, base);
  const homeText = visibleText(home.text, 7000);
  if (homeText.length < 80 && !page.title) throw new Error("the page has no readable text");

  const [inner, sheets] = await Promise.all([
    Promise.all(
      innerLinks(home.text, base, 3).map((u) =>
        fetchText(u, { timeout: 6000 })
          .then((r) => ({ url: r.url.pathname, text: visibleText(r.text, 3000) }))
          .catch(() => null),
      ),
    ),
    Promise.all(
      stylesheets(home.text, base, 2).map((u) =>
        fetchText(u, { timeout: 5000, max: MAX_CSS, accept: "text/css" })
          .then((r) => r.text)
          .catch(() => ""),
      ),
    ),
  ]);

  const { color, accent } = pickColors(page.inlineCss + "\n" + sheets.join("\n"), page.themeColor);
  return {
    url: base.href,
    domain: domainOf(base),
    title: page.title,
    description: page.description,
    siteName: page.siteName,
    headings: page.headings,
    logo: page.logo.startsWith("https://") ? page.logo : "",
    color,
    accent,
    pages: [{ url: "/", text: homeText }, ...inner.filter((p) => p && p.text.length > 80)],
  };
}
