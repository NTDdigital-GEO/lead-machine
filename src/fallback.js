// Rule-based generator. Used when no Claude API key is configured (local demo) and as a
// safety net when the API call fails, so a visitor still gets a result instead of an error.
// It reads the same website data but picks from fixed templates, so the output is generic.

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const INDUSTRIES = [
  { key: "home", label: "Home services", audience: "homeowners", words: /roof|plumb|hvac|heating|cooling|electric|remodel|contractor|landscap|paint|floor|cleaning|pest|garage|solar|construction|handyman/ },
  { key: "health", label: "Health and wellness", audience: "patients", words: /dental|dentist|clinic|chiropr|medical|doctor|physio|therapy|wellness|med ?spa|dermatolog|orthodont|acupunct|optomet/ },
  { key: "pro", label: "Professional services", audience: "clients", words: /law|attorney|legal|account|cpa|tax|bookkeep|financial|insurance|wealth|advisor|consult/ },
  { key: "food", label: "Restaurant and food", audience: "guests", words: /restaurant|cafe|café|coffee|bakery|catering|menu|pizza|sushi|grill|bistro|bar\b|brewery/ },
  { key: "auto", label: "Automotive", audience: "drivers", words: /auto|car\b|cars\b|dealer|vehicle|collision|tire|mechanic|truck/ },
  { key: "realestate", label: "Real estate", audience: "buyers and sellers", words: /real estate|realtor|realty|mortgage|homes for sale|listing|property management/ },
  { key: "retail", label: "Retail and e-commerce", audience: "shoppers", words: /shop|store|boutique|furniture|jewel|apparel|free shipping|add to cart|collection/ },
  { key: "b2b", label: "B2B services", audience: "buyers", words: /software|saas|platform|b2b|enterprise|agency|marketing|advertising|seo\b|it services|managed services|logistics|manufactur/ },
];
const OTHER = { key: "other", label: "Local business", audience: "customers" };

const PLANS = {
  home: { format: "checklist", pain: "Not knowing how to compare contractors before a big project", title: "The 12-Point Contractor Hiring Checklist", subtitle: "What to check before you sign, so your project stays on budget and on schedule.", chapters: ["The 3 questions to ask first", "Licences, insurance and references", "Reading a quote line by line", "Red flags that cost money", "Payment terms that protect you", "Your next step"] },
  health: { format: "guide", pain: "Not knowing which treatment is right or what to expect", title: "The New Patient Guide to Choosing the Right Treatment", subtitle: "Plain-English answers to the questions people ask before their first visit.", chapters: ["Why the right choice matters", "Your options, side by side", "What a first visit looks like", "Questions to ask your provider", "Common mistakes to avoid", "Your next step"] },
  pro: { format: "checklist", pain: "Worrying about missing something costly", title: "The Year-End Checklist: 10 Things to Review Before You File", subtitle: "A short list to work through with your advisor so nothing is left to the last week.", chapters: ["Documents to gather first", "Ten items to review, in order", "Deadlines to put in your calendar", "Questions to bring to your advisor", "Your next step"] },
  food: { format: "offer", pain: "Wanting a reason to try somewhere new", title: "Join the VIP List: A Welcome Treat on Your Next Visit", subtitle: "Members hear about specials first and get a little something on their birthday.", chapters: ["Your welcome offer", "Birthday and anniversary perks", "Early word on specials and events", "How to redeem"] },
  auto: { format: "checklist", pain: "Fear of overpaying or missing a problem", title: "The Car Buyer's Checklist: 11 Things to Check Before You Sign", subtitle: "Walk onto the lot knowing what to look at, what to ask and what to skip.", chapters: ["Before you visit", "Inspecting the vehicle", "The test drive", "Reading the paperwork", "Trade-in and financing questions", "Your next step"] },
  realestate: { format: "guide", pain: "Not knowing where to start in this market", title: "The First-Step Guide to Buying or Selling a Home", subtitle: "What happens, in what order, and what to decide before you talk to anyone.", chapters: ["Where you stand today", "The steps, in order", "Costs to plan for", "Choosing who to work with", "Mistakes that slow people down", "Your next step"] },
  retail: { format: "quiz", pain: "Too many options and no easy way to choose", title: "Find Your Best Fit in 60 Seconds", subtitle: "Six quick questions that point you to the right choice for how you live.", chapters: ["6 quick questions", "Your result", "What we recommend for you", "A welcome offer to get started"] },
  b2b: { format: "template", pain: "Needing to move faster without starting from scratch", title: "The Vendor Evaluation Template", subtitle: "A ready-to-use scorecard for comparing providers side by side.", chapters: ["The scorecard", "A filled-in example", "How to weight what matters", "Questions to ask on the call", "Your next step"] },
  other: { format: "checklist", pain: "Not knowing how to choose the right provider", title: "The 10-Point Checklist for Choosing the Right Provider", subtitle: "A quick way to compare your options and avoid the common mistakes.", chapters: ["The 3 questions to ask first", "Ten things to check, in order", "Red flags to watch for", "A simple way to score your options", "Your next step"] },
};

function brandName(site) {
  if (site.siteName) return site.siteName.slice(0, 60);
  // "Home | Summit Ridge Roofing" or "Summit Ridge Roofing - Denver Roofers": take the part most like the domain.
  const stem = site.domain.split(".")[0].replace(/[-_]/g, "");
  const parts = (site.title || "").split(/\s+[|\-–—·:]\s+/).map((p) => p.trim()).filter(Boolean);
  const match = parts.find((p) => p.toLowerCase().replace(/[^a-z0-9]/g, "").includes(stem.slice(0, 5)));
  if (match) return match.slice(0, 60);
  if (parts.length && parts[0].length <= 40) return parts[0];
  return site.domain.split(".")[0].split(/[-_]+/).filter(Boolean).map(cap).join(" ");
}

export function detectIndustry(site) {
  // The title and description say what the business is; body text often lists its customers' industries.
  const head = `${site.title} ${site.description} `.repeat(6);
  const hay = [head, site.headings.join(" "), site.pages[0]?.text.slice(0, 2000)].join(" ").toLowerCase();
  let best = OTHER, top = 0;
  for (const ind of INDUSTRIES) {
    const n = (hay.match(new RegExp(ind.words.source, "g")) || []).length;
    if (n > top) { top = n; best = ind; }
  }
  return best;
}

export function designFallback(site) {
  const ind = detectIndustry(site);
  const plan = PLANS[ind.key];
  const name = brandName(site);
  return {
    brand: {
      name,
      industry: ind.label,
      services: site.headings.slice(0, 4),
      audience: ind.audience,
      pains: [plan.pain],
      tone: "Clear and friendly",
      differentiators: [],
    },
    magnet: {
      format: plan.format,
      primary_pain: plan.pain,
      title_options: [plan.title],
      title: plan.title,
      subtitle: plan.subtitle,
      bullets: [
        `A clear starting point written for ${ind.audience}`,
        "The common mistakes, and how to avoid them",
        `A simple next step with ${name}`,
      ],
      chapters: plan.chapters.map((title) => ({ title, summary: "" })),
      cta: plan.format === "offer" ? "Unlock my offer" : `Send me the ${plan.format}`,
    },
  };
}

export function fullFallback(brand, magnet) {
  return {
    intro: `${magnet.subtitle} This is a starter outline built from ${brand.name}'s public website. Fill in each section with the details only your team knows.`,
    sections: magnet.chapters.map((c) => ({
      heading: c.title,
      body: c.summary || "",
      items: [],
    })),
    next_step: {
      heading: `Ready for the next step?`,
      body: `Contact ${brand.name} and we'll help you put this to work.`,
    },
  };
}
