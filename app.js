/* NTD Digital · Lead Machine Blueprint landing page */
(() => {
'use strict';

/* Fill in before launch: Stripe Payment Links and the lead-capture webhook. */
const CONFIG = { checkout: { launch: '', pro: '' }, webhook: '' };

/* ---------- content data ---------- */
const IND = {
  home:{l:'Home services & contractors',c:'homeowners',ck:'Contractor Hiring',calc:'Project Cost Calculator',quiz:'Which Upgrade Pays Off Most for Your Home?',guide:'Planning a Project Without Surprises',offer:'Priority Booking + a Free On-Site Estimate',tpl:'Home Maintenance Planner',proof:'Before and After Project Book',audit:'Free Home Inspection',thing:'project'},
  health:{l:'Health, dental & wellness',c:'patients',ck:'New Patient',calc:'Treatment Cost Estimator',quiz:'Which Treatment Is Right for You?',guide:'Choosing the Right Treatment',offer:'New Patient Welcome Offer',tpl:'Wellness Habit Tracker',proof:'Patient Results Gallery',audit:'Free Consultation',thing:'appointment'},
  pro:{l:'Legal, accounting & financial',c:'clients',ck:'Year-End Money and Tax',calc:'Savings Calculator',quiz:'Are You Leaving Money on the Table?',guide:'Avoiding the Costly Mistakes',offer:'Free 15-Minute Review',tpl:'Document Organizer Kit',proof:'Client Outcomes Report',audit:'Free Case Review',thing:'consultation'},
  food:{l:'Restaurants & cafés',c:'diners',ck:'Party and Catering Planning',calc:'Catering Cost Calculator',quiz:'What Should You Order Tonight?',guide:'Hosting a Group Dinner',offer:'VIP Club: Free Dessert and a Birthday Treat',tpl:'Party Menu Planner',proof:'Guest Favorites',audit:'Free Tasting',thing:'reservation'},
  retail:{l:'Retail & e-commerce',c:'shoppers',ck:'Smart Buying',calc:'Product Finder',quiz:'Find Your Perfect Match in 60 Seconds',guide:'Choosing the Right Product',offer:'10% Off Your First Order and Early Access',tpl:'Gift Planner',proof:'Customer Favorites Lookbook',audit:'Free Personal Styling',thing:'order'},
  auto:{l:'Auto dealers & repair',c:'drivers',ck:'Car Buying',calc:'Trade-In and Payment Calculator',quiz:'Which Vehicle Fits Your Life?',guide:'Buying a Car Without Overpaying',offer:'Service Special and a Priority Test Drive',tpl:'Maintenance Schedule',proof:'Customer Deals and Reviews',audit:'Free Trade-In Appraisal',thing:'test drive'},
  realestate:{l:'Real estate & mortgage',c:'buyers and sellers',ck:'Home Buying',calc:'Home Affordability Calculator',quiz:'Are You Ready to Buy?',guide:'Buying or Selling in This Market',offer:'Off-Market Listing Alerts',tpl:'Moving Planner',proof:'Recent Sales Report',audit:'Free Home Valuation',thing:'showing'},
  b2b:{l:'B2B services & software',c:'buyers',ck:'Vendor Selection',calc:'ROI Calculator',quiz:'How Ready Is Your Team?',guide:'Choosing the Right Solution',offer:'Extended Free Trial',tpl:'Plug-and-Play Template Kit',proof:'Customer Results Pack',audit:'Free Strategy Audit',thing:'demo'},
  other:{l:'Other local business',c:'customers',ck:'Hiring a Pro',calc:'Instant Price Estimator',quiz:'Which Option Is Right for You?',guide:'Choosing the Right Provider',offer:'First-Visit Offer',tpl:'Planning Worksheet',proof:'Customer Results',audit:'Free Assessment',thing:'visit'}
};
const GOAL = {calls:'Calls & bookings',quotes:'Quote requests',sales:'Online sales',list:'An email list'};
const NOW = {nothing:'They just leave',form:'A contact form only',news:'A newsletter signup',free:'A freebie that isn’t working'};
const TIX = {low:'Under $200',mid:'$200–$1,000',high:'$1,000–$5,000',prem:'$5,000+'};
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

const FMT = {
  checklist:{n:'Checklist',m:'PDF, 2 pages',cta:'Send Me the Checklist',t:i=>[`The 12-Point ${i.ck} Checklist`,`7 ${i.ck} Mistakes Most ${cap(i.c)} Make`,`Before You Decide: The ${i.ck} Checklist`],w:i=>`${cap(i.c)} want a simple system before they commit. A checklist is read in five minutes and makes you the expert who wrote it.`,x:['The 3 questions to ask first','12 must-check items, in order','Red flags that cost money','A simple scoring box','What to do next (your offer)']},
  guide:{n:'Buyer’s guide',m:'PDF, 6–8 pages',cta:'Get the Free Guide',t:i=>[`The Guide to ${i.guide}`,`${i.guide}: A Plain-English Guide for ${cap(i.c)}`,`Get It Right the First Time: ${i.guide}`],w:i=>`A bigger decision needs education first. A short guide earns trust before ${i.c} ever pick up the phone.`,x:['Why this decision matters now','The options, side by side','Typical costs and timelines','Mistakes to avoid','How to choose a provider','Next step: talk to us']},
  quiz:{n:'Quiz',m:'Interactive, 6 questions',cta:'Start the Quiz',t:(i,b)=>[i.quiz,`The 60-Second ${b} Quiz`,`6 Questions to Find Your Best Fit`],w:i=>`People love finding out where they stand. A quiz gives each of your ${i.c} a personal result and tells you exactly what they need.`,x:['6 quick multiple-choice questions','3 personal result types','A recommendation for each result','An offer matched to the result']},
  calc:{n:'Calculator',m:'Interactive web tool',cta:'Get My Number',t:(i,b)=>[`The 60-Second ${i.calc}`,`What Will It Really Cost? Free ${i.calc}`,`${b} ${i.calc}`],w:i=>`Price is the first question ${i.c} have. A calculator answers it in seconds and captures the serious buyers.`,x:['3 to 5 simple inputs','An instant price or savings range','What moves the number up or down','A button to book an exact quote']},
  offer:{n:'VIP offer',m:'Email and text club',cta:'Unlock My Offer',t:(i,b)=>[i.offer,`Join the ${b} VIP List`,`Members Only: ${i.offer}`],w:i=>`When buying is quick and frequent, a reason to act today beats education. A VIP offer turns browsers into ${i.c} who come back.`,x:['An instant welcome offer','A birthday or anniversary perk','Early access to specials','Email or text preference']},
  template:{n:'Template kit',m:'Editable files',cta:'Get the Template Kit',t:i=>[`The ${i.tpl}`,`Steal Our ${i.tpl}`,`The Done-for-You ${i.tpl}`],w:i=>`Busy ${i.c} want the asset, not the lecture. A template saves them hours and shows how you work.`,x:['The ready-to-use template','A filled-in example','A one-page how-to','Where we can help']},
  audit:{n:'Free audit',m:'15-minute call and written findings',cta:'Book My Free Audit',t:i=>[`Get Your ${i.audit}`,`${i.audit}: See Exactly Where You Stand`,`Book a ${i.audit} This Week`],w:i=>`For high-ticket work, a personal review is the first step ${i.c} trust most, and it qualifies every lead before a sales call.`,x:['A short intake form','Review by a specialist','Written findings and priorities','An optional proposal']},
  proof:{n:'Case-study pack',m:'PDF, 5–7 pages',cta:'Send Me the Case Studies',t:i=>[i.proof,`How We Did It: ${i.proof}`,`${i.proof}: Real Projects, Real Numbers`],w:i=>`${cap(i.c)} making a big decision want proof before they talk to sales. Your real results do the selling.`,x:['3 short customer stories (your real ones)','The problem, the plan, the result','What it cost and how long it took','How to get the same result']}
};

/* format scores per industry, then boosts per goal and ticket size */
const BASE = {
  home:{calc:5,checklist:4,guide:3,offer:2,audit:3,proof:3,quiz:2,template:1},
  health:{quiz:5,guide:4,offer:4,checklist:3,calc:2,audit:2,proof:2,template:0},
  pro:{checklist:5,guide:4,calc:3,audit:4,quiz:3,template:2,proof:2,offer:0},
  food:{offer:6,quiz:3,checklist:1,guide:1,calc:1,audit:0,proof:1,template:1},
  retail:{quiz:5,offer:5,guide:3,checklist:2,calc:1,template:1,proof:1,audit:0},
  auto:{calc:5,checklist:4,offer:3,guide:3,quiz:2,audit:2,proof:2,template:0},
  realestate:{calc:5,guide:5,checklist:4,quiz:2,audit:3,proof:2,offer:0,template:1},
  b2b:{template:5,audit:4,proof:4,quiz:3,guide:3,checklist:2,calc:3,offer:0},
  other:{checklist:4,guide:3,offer:3,quiz:3,calc:2,audit:2,proof:2,template:1}
};
const BOOST = {
  calls:{offer:2,checklist:1,calc:1}, quotes:{calc:2,audit:2,checklist:1,proof:1}, sales:{offer:2,quiz:2}, list:{quiz:2,guide:2,template:1,checklist:1},
  low:{offer:2,quiz:1,audit:-2,proof:-1}, mid:{checklist:1,calc:1}, high:{calc:1,guide:1,proof:1,audit:1}, prem:{audit:2,proof:2,guide:1,offer:-2}
};
const FIELDS = {calls:['First name','Phone','Email'],quotes:['First name','Email','ZIP code','What do you need?'],sales:['Email'],list:['First name','Email']};
const THANKS = {calls:'Tap to call or pick a time on the calendar right now',quotes:'Request your exact quote in 2 minutes',sales:'Use code WELCOME at checkout; it expires in 72 hours',list:'Watch your inbox, and follow along on social'};
const FINAL = {calls:i=>`Ready when you are: book your ${i.thing}`,quotes:()=>'Your free quote is one click away',sales:()=>'Your welcome code expires tonight',list:()=>'Something for subscribers only'};
const GCTA = {calls:'Book now / call',quotes:'Request a quote',sales:'Shop with code',list:'Reply or click through'};

/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const domainOf = u => {
  let s = String(u || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '');
  s = s.split(/[\/?#]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : '';
};
const brandOf = d => d.split('.')[0].split(/[-_]+/).filter(Boolean).map(cap).join(' ') || 'Your Business';
const sheetId = d => { let h = 7; for (const c of d) h = (h * 31 + c.charCodeAt(0)) % 9000; return 'LM-' + (1000 + h); };
const low = s => s.replace(/^[A-Z](?=[a-z])/, m => m.toLowerCase());
const fmt = n => n.toLocaleString('en-US');
const badge = s => s === 2 ? 'OK' : s === 1 ? 'Fix' : 'Build';

function rank(a) {
  const sc = {...BASE[a.ind]};
  for (const k of [a.goal, a.tix]) for (const [f, v] of Object.entries(BOOST[k] || {})) sc[f] = (sc[f] || 0) + v;
  return Object.keys(sc).sort((x, y) => sc[y] - sc[x]).slice(0, 3);
}
function readiness(now) {
  const m = {nothing:[0,0,0],form:[0,1,0],news:[1,1,1],free:[1,1,1]}[now] || [0,0,0];
  const lab = ['Missing','Weak','In place'];
  const notes = {
    nothing:['No reason to leave an email','No page built to capture leads','Nothing follows up'],
    form:['Only “contact us”, which few cold visitors fill in','A form, but no offer above it','No automatic follow-up'],
    news:['“Join our newsletter” rarely feels worth an email','The signup box isn’t a selling page','Emails go out, but don’t lead to a sale'],
    free:['You have a freebie; the blueprint upgrades it','The page selling it needs work','Follow-up needs a clear path to buy']
  }[now] || ['','',''];
  return ['The bait','The landing page','The follow-up'].map((t, k) => ({t, s:m[k], l:lab[m[k]], n:notes[k]}));
}

/* ---------- state ---------- */
const SAMPLE = {url:'summitridgeroofing.com',biz:'Summit Ridge Roofing',ind:'home',goal:'quotes',now:'form',tix:'high'};
let cur = {...SAMPLE}, pick = 0, isSample = true, lead = {url:'',email:''}, ans = {}, step = 0;
const ctx = a => {
  const d = domainOf(a.url) || 'yourbusiness.com', b = (a.biz || '').trim() || brandOf(d), fmts = rank(a), fk = fmts[pick] || fmts[0];
  return {a, d, b, i:IND[a.ind], fmts, fk, f:FMT[fk]};
};

/* ---------- rendering ---------- */
function drawHero(c) {
  $('rName').textContent = c.b;
  $('rId').textContent = 'Lead Machine Blueprint · ' + sheetId(c.d);
  $('rMag').textContent = c.f.n + ': ' + c.f.t(c.i, c.b)[0];
  $('rReady').innerHTML = readiness(c.a.now).map(x => `<div><b>${esc(cap(x.t.replace('The ', '')))}</b><span class="s${x.s}">${badge(x.s)}</span></div>`).join('');
}

function drawPlan(c) {
  $('sTag').hidden = !isSample;
  $('pTitle').textContent = isSample ? 'What’s inside your Lead Machine Blueprint' : `${c.b}’s Lead Machine Blueprint`;
  $('pSub').textContent = `${c.i.l} · Goal: ${GOAL[c.a.goal]} · Typical customer: ${TIX[c.a.tix]} · ${sheetId(c.d)}`;
  $('planCta').hidden = !isSample;
  $('ready').innerHTML = readiness(c.a.now).map(x => `<div class="rd"><span>${esc(x.t)}</span><strong>${esc(x.l)}<i class="s${x.s}">${badge(x.s)}</i></strong><span>${esc(x.n)}</span></div>`).join('');

  const titles = c.f.t(c.i, c.b);
  $('p-lm').innerHTML = `
    <div class="opts" role="group" aria-label="Lead magnet options">${c.fmts.map((k, n) => `<button type="button" class="opt" data-pick="${n}" aria-pressed="${n === pick}">${esc(FMT[k].n)}<small>${n === 0 ? 'Recommended' : 'Alternative ' + n}</small></button>`).join('')}</div>
    <div class="g2">
      <div><h3>${esc(c.f.n)} for ${esc(c.i.c)}</h3><p>${esc(c.f.w(c.i))}</p><p class="mut small titles-label">Title options (top one recommended):</p><ol class="titles">${titles.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>
      <div><h3>What’s inside</h3><ul>${c.f.x.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        <dl class="kv"><dt>Format</dt><dd>${esc(c.f.m)}</dd><dt>Leads to</dt><dd>${esc(GOAL[c.a.goal])}</dd>${c.a.now === 'free' ? '<dt>Note</dt><dd>Replaces or upgrades your current freebie</dd>' : ''}${['quiz','calc'].includes(c.fk) ? '<dt>Build</dt><dd>Interactive format, included in Launch Pro</dd>' : ''}</dl>
      </div>
    </div>`;

  $('p-lp').innerHTML = `
    <div class="g2">
      <div class="wf"><div class="bar">${esc(c.d)}/free-${esc(c.fk)}</div>
        <div class="blk"><h4>1 · ${esc(titles[0])}</h4><p>Free for ${esc(c.i.c)} · ${esc(c.f.m)}</p><div class="fld">${FIELDS[c.a.goal].map(x => `<span>${esc(x)}</span>`).join('')}</div><span class="fake">${esc(c.f.cta)}</span></div>
        <div class="blk"><h4>2 · What you’ll get</h4><p>${c.f.x.slice(0, 3).map(esc).join(' · ')}</p></div>
        <div class="blk"><h4>3 · Proof strip</h4><p>Your Google rating and review count, two real reviews, badges</p></div>
        <div class="blk"><h4>4 · Quick FAQ</h4><p>Is it free? How fast do I get it? Will you spam me?</p></div>
        <div class="blk"><h4>5 · Repeat the button</h4><p>${esc(c.f.cta)}</p></div>
      </div>
      <div><h3>Why it’s built this way</h3><ul class="why">
        <li>The headline is the lead magnet’s title, so the ad, page and download all match.</li>
        <li>The form asks only for ${esc(FIELDS[c.a.goal].join(', ').toLowerCase())}.</li>
        <li>Outcome bullets, not features: visitors decide in seconds.</li>
        <li>Proof uses your real reviews and numbers only.</li>
        <li>Thank-you page: ${esc(THANKS[c.a.goal])}.</li>
      </ul></div>
    </div>`;

  const em = [
    ['Day 0','Deliver',`Here’s your ${low(c.f.n)} from ${c.b}`,'Deliver it, point to the one quick win inside, and ask one question they can reply to.'],
    ['Day 1','Story',`The mistake we see ${c.i.c} make most`,'Why you made this, the common mistake, and how you help.'],
    ['Day 3','Proof','How one customer got the result they wanted','One real customer story with real numbers: problem, plan, result.'],
    ['Day 5','Objections','“Is it worth it?” Honest answers','Price, timing and trust questions answered plainly.'],
    ['Day 7','Offer',FINAL[c.a.goal](c.i),'A clear next step with a reason to act now. Call to action: ' + GCTA[c.a.goal] + '.']
  ];
  $('p-em').innerHTML = `<ol class="tl">${em.map(([d, k, s, t]) => `<li><div class="day">${d}<small>${k}</small></div><div><h4>${esc(s)}</h4><p>${esc(t)}</p></div></li>`).join('')}</ol>`;

  const hrs = [
    ['Hour 0–2','Kickoff','Intake form, logo and brand colors, website and email platform access'],
    ['Hour 2–24','Copy','Lead magnet content, landing page and 5 emails written from this blueprint'],
    ['Hour 24–48','Design and build',`${c.f.n} designed; landing and thank-you pages built and tested on mobile`],
    ['Hour 48–68','Automation','Form connected to your email platform, 5 emails loaded, test leads run'],
    ['Hour 68–72','Launch','Final check, go live, and a short handoff video']
  ];
  $('p-72').innerHTML = `<ol class="tl">${hrs.map(([h, k, t]) => `<li><div class="day hr">${h}<small>${k}</small></div><div><p class="ink">${esc(t)}</p></div></li>`).join('')}</ol><a class="btn" href="#offer">See launch packages</a>`;

  $('oSub').textContent = `NTD’s in-house designers and copywriters take ${isSample ? 'your' : c.b + '’s'} blueprint and build the ${low(c.f.n)}, landing page and 5 follow-up emails, then switch everything on.`;
}
const render = () => { const c = ctx(cur); drawHero(c); drawPlan(c); };

/* ---------- dialogs ---------- */
let lastFocus = null;
function openDlg(id) {
  lastFocus = document.activeElement;
  $(id).hidden = false;
  document.body.classList.add('locked');
}
function closeDlg(id) {
  if ($(id).hidden) return;
  $(id).hidden = true;
  if ($('quiz').hidden && $('modal').hidden) document.body.classList.remove('locked');
  if (lastFocus && lastFocus.focus) lastFocus.focus({preventScroll:true});
}
/* keep Tab inside the open dialog */
function trap(e) {
  const dlg = ['quiz','modal'].map($).find(d => !d.hidden);
  if (!dlg || e.key !== 'Tab') return;
  const f = [...dlg.querySelectorAll('button:not([hidden]),a[href]')].filter(el => el.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

/* ---------- capture forms → quiz ---------- */
const QS = [
  ['What kind of business is it?','ind',Object.fromEntries(Object.entries(IND).map(([k, v]) => [k, v.l]))],
  ['What do you want more of?','goal',GOAL],
  ['Today, when a visitor isn’t ready to buy…','now',NOW],
  ['What’s a typical customer worth to you?','tix',TIX]
];
function drawQ() {
  const [t, key, opts] = QS[step];
  $('qN').textContent = `Question ${step + 1} of 4`;
  $('qP').style.width = ((step + 1) * 25) + '%';
  $('qT').textContent = t;
  $('qB').hidden = step === 0;
  $('qO').innerHTML = Object.entries(opts).map(([k, v]) => `<button type="button" data-k="${key}" data-v="${k}"${ans[key] === k ? ' class="on" aria-pressed="true"' : ''}>${esc(v)}</button>`).join('');
  const first = $('qO').querySelector('button.on') || $('qO').querySelector('button');
  if (first) first.focus();
}
function start(u, e, errEl) {
  const miss = [];
  if (!domainOf(u)) miss.push('your website');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())) miss.push('a valid email');
  if (miss.length) { errEl.textContent = 'Please add ' + miss.join(' and ') + '.'; return; }
  errEl.textContent = '';
  lead = {url:u, email:e.trim()}; ans = {}; step = 0;
  openDlg('quiz'); drawQ();
}
function sendLead() {
  if (!CONFIG.webhook) return;
  const payload = {...cur, email:lead.email, format:rank(cur)[0], sheet:sheetId(domainOf(cur.url)), page:location.href, ts:new Date().toISOString()};
  try { fetch(CONFIG.webhook, {method:'POST', mode:'no-cors', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)}).catch(() => {}); } catch (_) {}
}

$('f1').addEventListener('submit', ev => { ev.preventDefault(); start($('u1').value, $('e1').value, $('er1')); });
$('f2').addEventListener('submit', ev => { ev.preventDefault(); start($('u2').value, $('e2').value, $('er2')); });
$('qO').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-k]'); if (!b) return;
  ans[b.dataset.k] = b.dataset.v;
  if (step < 3) { step++; drawQ(); return; }
  closeDlg('quiz');
  cur = {url:lead.url, biz:'', ...ans}; pick = 0; isSample = false;
  render(); sendLead();
  showTab(tabs[0]);
  $('plan').scrollIntoView({behavior:'smooth', block:'start'});
});
$('qB').addEventListener('click', () => { if (step > 0) { step--; drawQ(); } });
$('qX').addEventListener('click', () => closeDlg('quiz'));

/* ---------- tabs, lead-magnet options, copy ---------- */
const tabs = [...document.querySelectorAll('.tab')];
function showTab(t) {
  tabs.forEach(x => {
    const on = x === t;
    x.setAttribute('aria-selected', on);
    x.tabIndex = on ? 0 : -1;
    $(x.getAttribute('aria-controls')).hidden = !on;
  });
}
tabs.forEach((t, k) => {
  t.addEventListener('click', () => showTab(t));
  t.addEventListener('keydown', e => {
    let n = null;
    if (e.key === 'ArrowRight') n = tabs[(k + 1) % tabs.length];
    else if (e.key === 'ArrowLeft') n = tabs[(k + tabs.length - 1) % tabs.length];
    else if (e.key === 'Home') n = tabs[0];
    else if (e.key === 'End') n = tabs[tabs.length - 1];
    if (n) { e.preventDefault(); n.focus(); showTab(n); }
  });
});
$('p-lm').addEventListener('click', e => {
  const b = e.target.closest('[data-pick]'); if (!b) return;
  pick = +b.dataset.pick; render();
  const again = $('p-lm').querySelector(`[data-pick="${pick}"]`); if (again) again.focus();
});
$('copy').addEventListener('click', async () => {
  const c = ctx(cur), t = c.f.t(c.i, c.b);
  const txt = [
    `${c.b}: Lead Machine Blueprint (${sheetId(c.d)})`,
    `Lead magnet: ${c.f.n}: ${t[0]}`,
    `Alt titles: ${t[1]} | ${t[2]}`,
    `Inside: ${c.f.x.join('; ')}`,
    `Landing page form: ${FIELDS[c.a.goal].join(', ')} | Button: ${c.f.cta}`,
    `Thank-you page: ${THANKS[c.a.goal]}`,
    `Emails: Day 0 deliver, Day 1 story, Day 3 proof, Day 5 objections, Day 7 ${FINAL[c.a.goal](c.i)}`
  ].join('\n');
  try { await navigator.clipboard.writeText(txt); $('copy').textContent = 'Copied'; }
  catch (_) { $('copy').textContent = 'Copy not allowed here'; }
  setTimeout(() => { $('copy').textContent = 'Copy blueprint as text'; }, 2000);
});
document.querySelectorAll('[data-go=top]').forEach(b => b.addEventListener('click', () => {
  $('f1').scrollIntoView({behavior:'smooth', block:'center'});
  setTimeout(() => $('u1').focus({preventScroll:true}), 400);
}));

/* ---------- leak calculator ---------- */
function leak() {
  const v = Math.max(0, Math.round(+$('cv').value || 0));
  const q = Math.min(v, Math.max(0, Math.round(+$('ci').value || 0)));
  const r = +$('cr').value, gone = v - q, add = Math.round(gone * r / 100);
  $('crv').textContent = r + '%';
  $('cLeave').textContent = fmt(gone);
  $('cAdd').textContent = fmt(add);
  $('cYear').textContent = `That’s about ${fmt(add * 12)} people a year you could keep in touch with, instead of losing them.`;
}
['cv','ci','cr'].forEach(id => $(id).addEventListener('input', leak));

/* ---------- checkout modal ---------- */
const TIER = {launch:['72-Hour Launch','$799'], pro:['72-Hour Launch Pro','$1,497']};
document.querySelectorAll('[data-tier]').forEach(b => b.addEventListener('click', () => {
  const k = b.dataset.tier, c = ctx(cur), url = CONFIG.checkout[k];
  $('mD').innerHTML = `<dt>Package</dt><dd>${TIER[k][0]}</dd><dt>Price</dt><dd>${TIER[k][1]} one-time</dd><dt>Blueprint</dt><dd>${isSample ? 'Build your free blueprint first, or we’ll create it at kickoff' : esc(c.b) + ' · ' + sheetId(c.d)}</dd>`;
  $('mGo').href = url || '#';
  $('mNote').textContent = url ? 'You’ll finish payment on our secure checkout page, then get the intake form.' : 'Checkout isn’t connected yet. Call (888) 892-3456 and we’ll get you started.';
  openDlg('modal'); $('mX').focus();
}));
$('mX').addEventListener('click', () => closeDlg('modal'));
$('mGo').addEventListener('click', e => { if ($('mGo').getAttribute('href') === '#') e.preventDefault(); });
['quiz','modal'].forEach(id => $(id).addEventListener('click', e => { if (e.target.id === id) closeDlg(id); }));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeDlg('quiz'); closeDlg('modal'); }
  trap(e);
});

leak(); render();
})();
