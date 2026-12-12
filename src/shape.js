// The shape of a lead magnet as the pages expect it: format labels and the clean-up applied to
// generated output. Kept free of imports so the Worker and the static demo can both use it.

export const FORMATS = {
  checklist: "Checklist",
  guide: "Guide",
  template: "Template",
  quiz: "Self-assessment",
  calculator: "Cost worksheet",
  consultation: "Free review",
  case_study: "Results report",
  offer: "Welcome offer",
};

/* ---------- tidy model output before it is stored or shown ---------- */

const text = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const texts = (v, n, max) => (Array.isArray(v) ? v : []).map((x) => text(x, max)).filter(Boolean).slice(0, n);

export function tidyDesign(d) {
  const b = d?.brand || {}, m = d?.magnet || {};
  const format = FORMATS[m.format] ? m.format : "checklist";
  const title = text(m.title, 140) || text(m.title_options?.[0], 140);
  return {
    brand: {
      name: text(b.name, 80),
      industry: text(b.industry, 80),
      services: texts(b.services, 6, 100),
      audience: text(b.audience, 200),
      pains: texts(b.pains, 5, 200),
      tone: text(b.tone, 120),
      differentiators: texts(b.differentiators, 5, 200),
    },
    magnet: {
      format,
      formatLabel: FORMATS[format],
      primary_pain: text(m.primary_pain, 240),
      title_options: texts(m.title_options, 3, 140),
      title,
      subtitle: text(m.subtitle, 260),
      bullets: texts(m.bullets, 3, 180),
      chapters: (Array.isArray(m.chapters) ? m.chapters : [])
        .map((c) => ({ title: text(c?.title, 120), summary: text(c?.summary, 240) }))
        .filter((c) => c.title)
        .slice(0, 12),
      cta: text(m.cta, 40),
    },
  };
}

const para = (v, max) => String(v ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

export function tidyFull(f) {
  return {
    intro: para(f?.intro, 900),
    sections: (Array.isArray(f?.sections) ? f.sections : [])
      .map((s) => ({ heading: text(s?.heading, 140), body: para(s?.body, 2000), items: texts(s?.items, 14, 400) }))
      .filter((s) => s.heading)
      .slice(0, 14),
    next_step: { heading: text(f?.next_step?.heading, 120), body: para(f?.next_step?.body, 600) },
  };
}
