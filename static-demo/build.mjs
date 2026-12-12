// Builds the static demo of the site for GitHub Pages:  npm run build:pages
//
// GitHub Pages serves files only, so the Worker's /api/* routes are replaced by a stand-in that
// runs in the browser (static-demo/api.js). The demo shows the design and the flow with sample
// results; it does not read websites, send email or take payments.
//
// Output: dist-pages/lead-machine/  (the folder name matches the GitHub Pages address, so serving
// dist-pages/ locally reproduces the live paths). Publish by copying its contents to the root of
// the gh-pages branch.

import { cp, rm, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "dist-pages", "lead-machine");
const PAGES = ["index.html", "m/index.html", "services/index.html", "apply/index.html"];

const NOTICE = "Design preview. This page shows sample results and does not read your website yet. Nothing you enter is sent or saved.";
const NOTICE_CSS = `
/* ---------- static demo notice (added by static-demo/build.mjs) ---------- */
.demo-note{margin:0;padding:9px max(5vw,16px);background:#fff4d6;border-bottom:1px solid #ecd28a;color:#4a3a05;font:600 14px/1.45 Inter,system-ui,sans-serif;text-align:center}
@media print{.demo-note{display:none}}
`;

/** Replace exactly one occurrence, or stop: a silent miss would publish a broken demo. */
function swap(text, from, to, file) {
  const parts = text.split(from);
  if (parts.length !== 2) throw new Error(`${file}: expected one "${from}", found ${parts.length - 1}`);
  return parts.join(to);
}
async function rewrite(file, fn) {
  const full = path.join(out, file);
  await writeFile(full, fn(await readFile(full, "utf8")));
}

await rm(path.join(root, "dist-pages"), { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(path.join(root, "public"), out, { recursive: true });

// The in-browser stand-in for the Worker, with the modules it shares with the Worker.
await mkdir(path.join(out, "js", "demo"), { recursive: true });
for (const name of ["fallback.js", "catalog.js", "shape.js"]) await cp(path.join(root, "src", name), path.join(out, "js", "demo", name));
await writeFile(
  path.join(out, "js", "demo", "api.js"),
  (await readFile(path.join(root, "static-demo", "api.js"), "utf8")).replaceAll('from "../src/', 'from "./'),
);
await rewrite("js/shared.js", (s) => swap(s, "const STATIC_DEMO = false;", "const STATIC_DEMO = true;", "js/shared.js"));

// Every page says it is a preview, and search engines are asked to leave it out.
for (const page of PAGES) {
  await rewrite(page, (html) => {
    if (!html.includes('name="robots"')) html = swap(html, "</head>", '<meta name="robots" content="noindex">\n</head>', page);
    return swap(html, "<body>", `<body>\n<p class="demo-note" role="note">${NOTICE}</p>`, page);
  });
}
await rewrite("styles.css", (css) => css + NOTICE_CSS);

// No Jekyll processing: publish the files exactly as they are.
await writeFile(path.join(out, ".nojekyll"), "");

console.log(`Static demo written to ${path.relative(root, out)}/`);
