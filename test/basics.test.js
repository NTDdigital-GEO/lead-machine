import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeUrl, pickColors, extractPage, visibleText } from "../src/site.js";
import { buildOrder } from "../src/catalog.js";
import { tidyDesign } from "../src/ai.js";
import { designFallback } from "../src/fallback.js";

test("only public http(s) sites are accepted", () => {
  assert.equal(normalizeUrl("yourbusiness.com").href, "https://yourbusiness.com/");
  assert.equal(normalizeUrl("http://www.example.org/about#team").href, "http://www.example.org/about");
  for (const bad of ["", "localhost", "http://127.0.0.1", "http://[::1]/", "10.0.0.5", "router.local", "ftp://site.com",
    "https://user:pw@site.com", "https://site.com:8080", "javascript:alert(1)", "not a url", "intranet"]) {
    assert.equal(normalizeUrl(bad), null, bad);
  }
});

test("brand colour ignores greys and prefers named brand variables", () => {
  const css = "body{color:#333;background:#ffffff} a{color:#1b4f9c} .b{background:#1b4f9c} :root{--brand-primary:#e5431f} .x{border:1px solid #eeeeee}";
  assert.equal(pickColors(css).color, "#e5431f");
  assert.equal(pickColors("a{color:#1b4f9c} b{color:#1B4F9C} i{color:#f00}").color, "#1b4f9c");
  assert.equal(pickColors("body{color:#111;background:#fff}").color, "");
  assert.equal(pickColors("a{color:#1b4f9c}", "#0a7d3c").color, "#0a7d3c");
});

test("page extraction finds the title, headings and header logo", () => {
  const html = `<html><head><title>Summit Ridge Roofing | Denver</title><meta name="description" content="Roof repair &amp; replacement">
    <meta property="og:site_name" content="Summit Ridge Roofing"><script>var secret = "ignore me"</script></head>
    <body><header><img class="site-logo" src="/img/logo.svg" alt="Summit Ridge"></header><h1>Roofs done <em>right</em></h1><p>Call us today.</p></body></html>`;
  const page = extractPage(html, new URL("https://summitridge.com/"));
  assert.equal(page.title, "Summit Ridge Roofing | Denver");
  assert.equal(page.description, "Roof repair & replacement");
  assert.equal(page.siteName, "Summit Ridge Roofing");
  assert.deepEqual(page.headings, ["Roofs done right"]);
  assert.equal(page.logo, "https://summitridge.com/img/logo.svg");
  const text = visibleText(html, 500);
  assert.ok(text.includes("Call us today.") && !text.includes("ignore me"));
});

test("orders apply the same rules as the page", () => {
  const codes = (o) => o.lines.map((l) => l.code);
  assert.deepEqual(codes(buildOrder(["B2"])), ["B1", "B2"]); // a dependency is added
  assert.deepEqual(codes(buildOrder(["LAUNCH", "A", "C1"])), ["LAUNCH"]); // a package replaces single pieces
  assert.deepEqual(codes(buildOrder(["LAUNCH", "PRO"])), ["PRO"]);
  assert.deepEqual(codes(buildOrder(["ZH"])), []); // an add-on alone is not an order
  assert.deepEqual(codes(buildOrder(["A", "KIT"])), ["A"]); // the ads kit needs a delivered Lead Machine
  assert.deepEqual(codes(buildOrder(["KIT"], { delivered: true })), ["KIT"]);
  assert.equal(buildOrder(["A", "B1", "B2", "C1", "C2"]).total, 139500);
  assert.equal(buildOrder(["nope", 42, null]).total, 0);
});

test("model output is trimmed to what the page can show", () => {
  const d = tidyDesign({ brand: { name: "  Acme  ", services: Array(20).fill("x") }, magnet: { format: "poem", title_options: ["A", "B", "C", "D"], title: "", bullets: ["1", "2", "3", "4"], chapters: [{ title: "One" }, { title: "" }, {}] } });
  assert.equal(d.brand.name, "Acme");
  assert.equal(d.brand.services.length, 6);
  assert.equal(d.magnet.format, "checklist");
  assert.equal(d.magnet.title, "A");
  assert.equal(d.magnet.bullets.length, 3);
  assert.deepEqual(d.magnet.chapters, [{ title: "One", summary: "" }]);
});

test("the rule-based fallback reads the business type from its own description", () => {
  const site = { domain: "brightsmile.com", siteName: "", title: "Bright Smile Dental | Family Dentist in Austin", description: "Gentle dental care", headings: ["New patients welcome"], pages: [{ url: "/", text: "We also work with auto dealers and roofers." }] };
  const d = designFallback(site);
  assert.equal(d.brand.industry, "Health and wellness");
  assert.equal(d.brand.name, "Bright Smile Dental");
});
