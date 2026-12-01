// Hiring Job in Abu Dhabi — portable Express + Postgres app.
// Bilingual (Arabic + English): UI strings live in i18n.js; ?lang=ar|en
// switches language and is remembered in a `lang` cookie (default Arabic).
// Job CONTENT (titles, descriptions, requirements) stays exactly as posted.
// Starts EMPTY: no seed jobs, companies, applications or CVs.
// Admin account is created on first boot from ADMIN_EMAIL / ADMIN_PASSWORD
// (defaults in .env.example — change them before going live).
// No real payment gateway is connected: subscriptions are upgrade requests
// approved by the admin for 30 days (see /pricing).
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('./db');
const { matchScore } = require('./ats');
const v = require('./views');
const i18n = require('./i18n');

const app = express();
const PORT = process.env.PORT || 3000;

// Canonical base URL for SEO (canonical links, sitemap, share links).
// On Render this is the onrender.com URL; set BASE_URL when a custom domain is added.
const BASE_URL = (process.env.BASE_URL || 'https://hiring-job-in-abu-dhabi.onrender.com').replace(/\/$/, '');

// Static assets with a 1-day cache. Each redesign ships under a NEW stylesheet
// filename (style.v4.css), so returning visitors never see a stale cached design.
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1d', immutable: true }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || 'hiring-abu-dhabi-dev-secret',
  resave: false, saveUninitialized: false,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 },
}));

const upload = multer({
  dest: path.join(__dirname, 'uploads'),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, f, cb) => {
    const ok = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp']
      .includes(f.mimetype);
    cb(ok ? null : new Error('CV must be PDF or an image'), ok);
  },
});

// Job images (v5): companies may attach one image when posting a job.
// Images only, 5 MB max, stored in uploads/ under a safe unique name.
const jobImageUpload = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, 'uploads'),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
      cb(null, `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, f, cb) => {
    const ok = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']
      .includes(f.mimetype);
    cb(ok ? null : new Error('Job image must be an image file (PNG or JPG)'), ok);
  },
});

const PLANS = {
  free: { price: 0, limit: 1 },
  basic: { price: 29, limit: 5 },
  unlimited: { price: 79, limit: Infinity },
};

function planLimit(company) {
  if (!company) return 0;
  if (company.plan_expires_at && new Date(company.plan_expires_at) < new Date() && company.plan !== 'free') {
    return PLANS.free.limit; // expired paid plan falls back to the free limit
  }
  return PLANS[company.plan]?.limit ?? 1;
}

// ---- language helpers ----
function langOf(req, res) { return i18n.detectLang(req, res); }
function tOf(req, res) { const lang = langOf(req, res); return k => i18n.t(lang, k); }
// Render a full page in the request language (injects lang + switcher URL).
function render(req, res, opts) {
  const lang = langOf(req, res);
  const meta = opts.meta || seo({ description: i18n.t(lang, 'meta_default'), path: req.path });
  res.send(v.layout({ ...opts, meta, lang, switchUrl: i18n.switchUrl(req, lang === 'ar' ? 'en' : 'ar') }));
}
function errPage(req, user, msg) {
  const lang = langOf(req);
  const t = k => i18n.t(lang, k);
  return v.layout({
    title: t('error_title'), user, lang,
    switchUrl: i18n.switchUrl(req, lang === 'ar' ? 'en' : 'ar'),
    body: `<div class="error">${v.esc(msg)}</div><p><a href="/">${v.esc(t('back_home'))}</a></p>`,
  });
}

// SEO meta for a page: { description, path, ogType }.
function seo({ description, path = '', ogType = 'website' }) {
  return { description, ogType, canonical: path ? BASE_URL + path : BASE_URL + '/' };
}
function jobUrl(job) { return `${BASE_URL}/jobs/${job.id}`; }

// ---- auth helpers ----
async function currentUser(req) {
  if (!req.session.userId) return null;
  return db.getUserById(req.session.userId);
}
// Role separation (v5): each role has its own pages. A visitor who is not
// signed in is sent to THAT role's login page; a user signed in as a
// different role is sent to their own dashboard instead.
const ROLE_LOGIN = { seeker: '/login', company: '/company/login', admin: '/admin/login' };
const ROLE_HOME = { seeker: '/seeker/dashboard', company: '/company/dashboard', admin: '/admin' };
function requireRole(role) {
  return async (req, res, next) => {
    const u = await currentUser(req);
    if (!u) return res.redirect(ROLE_LOGIN[role] || '/login');
    if (u.role !== role) return res.redirect(ROLE_HOME[u.role] || '/');
    req.user = u; next();
  };
}
async function hashPw(pw) { return bcrypt.hash(pw, 10); }

// ---- public: home ----
app.get('/', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const user = await currentUser(req);
  const c = await db.counts();
  const banner = (await db.listAds('banner')).find(a => a.active);
  const jobs = await db.listJobs({});
  const featured = jobs.filter(j => j.featured).slice(0, 4);
  const latest = jobs.slice(0, 10);
  const companies = await db.listCompanies();
  const nameOf = id => (companies.find(x => x.id === Number(id)) || {}).name || '';
  const alerted = req.query.alerted === '1';
  const alertDup = req.query.alerted === 'dup';
  // Category counts for the reference-style category cards.
  const fieldCount = f => jobs.filter(j => j.field === f).length;
  const cats = i18n.FIELDS.map(f => `
    <a class="cat" href="/jobs?field=${encodeURIComponent(f.value)}">${v.esc(f[i18n.normLang(lang)])}<small>${v.esc(i18n.jobsCountText(fieldCount(f.value), lang))}</small></a>`).join('');
  render(req, res, {
    title: t('home_title'), user,
    meta: seo({ description: t('home_meta'), path: '/' }),
    hero: `
    <section class="hero"><div class="wrap"><h1>${v.esc(t('hero_title'))}</h1>
    <p>${v.esc(t('hero_sub'))}</p>
    <div class="stats">
      <div><b>${c.jobs}</b>${v.esc(t('stats_open_jobs'))}</div>
      <div><b>16K+</b>${v.esc(t('stats_fb'))}</div>
      <div><b>2.9K+</b>${v.esc(t('stats_ig'))}</div>
    </div>
    <form class="search" method="get" action="/jobs" role="search">
      <input type="search" name="q" placeholder="${v.esc(t('search_ph'))}" aria-label="${v.esc(t('search_aria'))}">
      <button class="btn" type="submit">${v.esc(t('search_btn'))}</button>
    </form></div></section>`,
    body: `
    ${v.adHtml(banner)}
    <section class="section" style="padding-top:8px"><div class="head-row"><div><h2>${v.esc(t('home_cats_title'))}</h2><p class="sub">${v.esc(t('home_cats_sub'))}</p></div></div>
    <div class="cats">${cats}</div></section>
    ${featured.length ? `<section class="section" style="padding-top:0"><div class="head-row"><div><h2>${v.esc(t('featured_title'))}</h2></div><a href="/jobs">${v.esc(t('view_all'))} ${lang === 'en' ? '→' : '←'}</a></div><div class="jobs">${featured.map(j => v.jobCard(j, nameOf(j.company_id), lang)).join('')}</div></section>` : ''}
    <section class="section" style="padding-top:0"><div class="head-row"><div><h2>${v.esc(t('latest_title'))}</h2></div><a href="/jobs">${v.esc(t('view_all'))} ${lang === 'en' ? '→' : '←'}</a></div>
    <div class="jobs">${latest.length ? latest.map(j => v.jobCard(j, nameOf(j.company_id), lang)).join('') : ''}</div>
    ${latest.length ? '' : `<div class="card empty-state"><p>${v.esc(t('empty_home'))}</p><p><a class="btn" href="/company/register">${v.esc(t('nav_register_company'))}</a></p></div>`}</section>
    <section class="section" style="padding-top:0"><div class="follow-panel">
      <h2>${v.esc(t('follow_title'))}</h2>
      <p>${v.esc(t('follow_text'))}</p>
      <div class="follow-actions"><a class="btn" href="#alerts">${v.esc(t('follow_cta'))}</a></div>
    </div></section>
    <section class="card alert-box" id="alerts"><h2>${v.esc(t('alerts_title'))}</h2>
    <p>${v.esc(t('alerts_text'))}</p>
    ${alerted ? `<div class="notice">${v.esc(t('alerts_ok'))}</div>` : ''}
    ${alertDup ? `<div class="notice">${v.esc(t('alerts_dup'))}</div>` : ''}
    <form method="post" action="/alerts">
      ${v.input(t('name_label'), 'name', '', 'text', true)}
      ${v.input(t('email_label'), 'email', '', 'email', true)}
      ${v.select(t('field_label'), 'field', v.fieldOptions(lang, t('all_label')))}
      ${v.select(t('area_label'), 'area', v.areaOptions(lang, t('all_label')))}
      <button class="btn" type="submit">${v.esc(t('alerts_subscribe'))}</button>
    </form></section>
  ` });
});

// ---- public: job search ----
app.get('/jobs', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const user = await currentUser(req);
  const { q = '', field = '', area = '', job_type = '' } = req.query;
  const sort = req.query.sort === 'oldest' ? 'oldest' : 'newest';
  const jobs = await db.listJobs({ q, field, area, job_type, sort });
  const companies = await db.listCompanies();
  const nameOf = id => (companies.find(x => x.id === Number(id)) || {}).name || '';
  const between = (await db.listAds('between_jobs')).find(a => a.active);
  const cards = jobs.map((j, i) => v.jobCard(j, nameOf(j.company_id), lang) + (i === 1 ? v.adHtml(between) : '')).join('');
  const hasFilters = q || field || area || job_type;
  const chips = [['', t('all_label')], ...i18n.FIELDS.map(f => [f.value, f[i18n.normLang(lang)]])].map(([val, label]) => {
    const href = val ? `/jobs?field=${encodeURIComponent(val)}` : '/jobs';
    return `<a class="chip" href="${v.esc(href)}" aria-pressed="${String(field) === String(val)}">${v.esc(label)}</a>`;
  }).join('');
  render(req, res, {
    title: t('jobs_title'), user,
    meta: seo({ description: t('jobs_meta'), path: '/jobs' }),
    body: `
    <section class="page-head"><div class="crumbs"><a href="/">${v.esc(t('nav_home'))}</a> / ${v.esc(t('jobs_title'))}</div>
    <h1>${v.esc(t('jobs_h1'))}</h1><p>${v.esc(t('jobs_meta'))}</p></section>
    <form class="toolbar" method="get" action="/jobs">
      <input type="search" name="q" value="${v.esc(q)}" placeholder="${v.esc(t('search_ph'))}" aria-label="${v.esc(t('search_aria'))}">
      ${v.bareSelect('field', v.fieldOptions(lang, t('all_label')), field, t('field_label'))}
      ${v.bareSelect('area', v.areaOptions(lang, t('all_label')), area, t('area_label'))}
      ${v.bareSelect('job_type', [['', t('all_label')], ...v.jobTypeOptions(lang)], job_type, t('filter_jobtype'))}
      ${v.bareSelect('sort', v.sortOptions(lang), sort, t('filter_sort'))}
      <button class="btn" type="submit">${v.esc(t('search_btn'))}</button>
    </form>
    <div class="chips">${chips}</div>
    <p class="count">${v.esc(i18n.jobsCountText(jobs.length, lang))}${hasFilters ? ' ' + v.esc(t('result_match')) : ''}</p>
    ${jobs.length ? `<div class="jobs">${cards}</div>` : `<div class="card empty-state"><p>${v.esc(t('empty_search'))}</p><p>${v.esc(t('empty_search_hint'))} <a href="/#alerts">${v.esc(t('alerts_title'))}</a>.</p>${hasFilters ? `<p><a class="btn btn-ghost" href="/jobs">${v.esc(t('view_all_jobs'))}</a></p>` : `<p><a class="btn" href="/company/register">${v.esc(t('post_job_btn'))}</a></p>`}</div>`}
  ` });
});

// ---- public: job alerts signup ----
// Stored only — no emails are sent yet (see admin dashboard note).
app.post('/alerts', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const user = await currentUser(req);
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).send(errPage(req, user, t('err_alert')));
  }
  const saved = await db.createAlert({ name, email, field: req.body.field || '', area: req.body.area || '' });
  res.redirect(saved ? `/?alerted=1&lang=${lang}#alerts` : `/?alerted=dup&lang=${lang}#alerts`);
});

// ---- public: job detail + apply ----
app.get('/jobs/:id', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const user = await currentUser(req);
  const job = await db.getJobById(req.params.id);
  if (!job) return res.status(404).send(errPage(req, user, t('err_job_missing')));
  const company = job.company_id ? await db.getCompanyById(job.company_id) : null;
  const inside = (await db.listAds('inside_job')).find(a => a.active);
  const cvs = user && user.role === 'seeker' ? await db.listCvs(user.id) : [];
  const liUrl = v.linkedInUrl(job.description);
  const waUrl = company ? v.whatsappApplyUrl(company.phone, job.title, jobUrl(job), lang) : '';
  const allOpen = await db.listJobs({});
  const related = allOpen.filter(j => j.id !== job.id && job.field && j.field === job.field).slice(0, 4);
  const companies = await db.listCompanies();
  const nameOf = id => (companies.find(x => x.id === Number(id)) || {}).name || '';
  const applyForm = user && user.role === 'seeker' ? `
    <h2 id="apply">${v.esc(t('apply_title'))}</h2>
    <form class="card" method="post" action="/jobs/${job.id}/apply" enctype="multipart/form-data">
      ${cvs.length ? `<label>${v.esc(t('apply_choose_cv'))}<select name="cv_id"><option value="">${v.esc(t('apply_no_cv'))}</option>${cvs.map(c => `<option value="${c.id}">${v.esc(c.full_name)} — ${v.esc(c.title)}</option>`).join('')}</select></label>` : `<p>${v.esc(t('apply_no_cv_yet'))} <a href="/seeker/cvs/new">${v.esc(t('apply_create_cv'))}</a>.</p>`}
      <label>${v.esc(t('apply_upload'))}<input type="file" name="cv_file" accept=".pdf,image/*"></label>
      ${v.input(t('apply_phone_label'), 'phone', user.phone || '', 'tel', true)}
      <label>${v.esc(t('apply_exp_label'))}<select name="experience"><option value="">—</option>${[['none', t('exp_none')], ['lt1', t('exp_lt1')], ['1_3', t('exp_1_3')], ['gt3', t('exp_gt3')]].map(([val, label]) => `<option value="${v.esc(val)}">${v.esc(label)}</option>`).join('')}</select></label>
      ${v.textarea(t('apply_message'), 'message')}
      <button class="btn" type="submit">${v.esc(t('apply_submit'))}</button>
    </form>
    <form method="post" action="/jobs/${job.id}/save" style="display:inline"><button class="btn btn-ghost" type="submit">${v.esc(t('save_job'))}</button></form>`
    : `<p id="apply"><a class="btn" href="/login">${v.esc(t('login_to_apply'))}</a></p>`;
  const companyCard = company ? `<div class="card company-card"><h3>${v.esc(t('about_company'))}</h3>
    <p><strong>${v.esc(company.name)}</strong></p>
    ${company.field ? `<p>${v.esc(t('company_field'))}: ${v.esc(i18n.fieldLabel(company.field, lang))}</p>` : ''}
    ${company.area ? `<p>${v.esc(t('company_area'))}: ${v.esc(i18n.areaLabel(company.area, lang))}</p>` : ''}
    ${company.phone ? `<p>${v.esc(t('company_phone'))}: <span dir="ltr">${v.esc(company.phone)}</span></p>` : ''}
    ${company.website ? `<p>${v.esc(t('company_website'))}: <a href="${v.esc(company.website)}" target="_blank" rel="noopener">${v.esc(company.website)}</a></p>` : ''}
    ${company.description ? `<p>${v.esc(company.description)}</p>` : ''}</div>` : '';
  const section2 = (title, text) => text && String(text).trim()
    ? `<h2>${v.esc(title)}</h2><p>${v.esc(text).replace(/\n/g, '<br>')}</p>` : '';
  const areaTxt = company && company.area ? i18n.areaLabel(company.area, lang) : 'Abu Dhabi';
  const jobMeta = lang === 'en'
    ? `${job.title} — ${company ? company.name : ''} in ${areaTxt}, ${v.jobTypeLabel(job.job_type, lang)}${job.salary ? ', ' + job.salary : ''}. Apply now on Abu Dhabi Jobs.`
    : `${job.title} — ${company ? company.name : ''} في ${areaTxt}، ${v.jobTypeLabel(job.job_type, lang)}${job.salary ? '، ' + job.salary : ''}. قدّم الآن على منصة وظائف أبوظبي.`;
  render(req, res, {
    title: job.title, user,
    meta: seo({
      description: jobMeta,
      path: `/jobs/${job.id}`, ogType: 'article',
    }),
    extraHead: v.jobJsonLd(job, company ? company.name : '', BASE_URL),
    body: `
    <div class="crumbs"><a href="/">${v.esc(t('nav_home'))}</a> / <a href="/jobs">${v.esc(t('jobs_title'))}</a> / ${v.esc(job.title)}</div>
    ${job.image_url ? `<img class="job-image" src="${v.esc(job.image_url)}" alt="${v.esc(job.title)}">` : ''}
    <div class="detail"><div>
      <h1>${v.esc(job.title)} ${job.featured ? `<span class="badge-featured">${v.esc(t('featured_badge'))}</span>` : ''}</h1>
      <div class="co">${v.esc(company ? company.name : '')}</div>
      <div class="meta">${job.area ? `<span>${v.esc(i18n.areaLabel(job.area, lang))}</span>` : ''}${job.salary ? `<span>${v.esc(job.salary)}</span>` : ''}<span>${v.esc(v.jobTypeLabel(job.job_type, lang))}</span><span>${v.esc(v.relDate(job.created_at, lang))}</span></div>
      ${section2(t('sec_description'), job.description)}
      ${section2(t('sec_requirements'), job.requirements)}
      ${section2(t('sec_benefits'), job.benefits)}
      ${job.keywords ? `<p>${v.esc(t('keywords_label'))}: ${v.esc(job.keywords).split(',').map(k => `<span class="tag">${v.esc(k.trim())}</span>`).join('')}</p>` : ''}
      ${companyCard}
      ${applyForm}
    </div>
    <aside class="side"><dl>
      <div><dt>${v.esc(t('area_label'))}</dt><dd>${v.esc(i18n.areaLabel(job.area, lang) || areaTxt)}</dd></div>
      <div><dt>${v.esc(t('salary_label'))}</dt><dd>${v.esc(job.salary || '—')}</dd></div>
      <div><dt>${v.esc(t('filter_jobtype'))}</dt><dd>${v.esc(v.jobTypeLabel(job.job_type, lang))}</dd></div>
      <div><dt>${v.esc(t('company_name'))}</dt><dd>${v.esc(company ? company.name : '')}</dd></div></dl>
      <a class="btn" href="#apply">${v.esc(t('apply_now'))}</a>
      ${liUrl ? `<a class="btn btn-li" href="${v.esc(liUrl)}" target="_blank" rel="noopener">${v.esc(t('apply_linkedin'))}</a>` : ''}
      ${waUrl ? `<a class="btn btn-wa" href="${v.esc(waUrl)}" target="_blank" rel="noopener">${v.esc(t('apply_whatsapp'))}</a>` : ''}
      <button class="btn btn-ghost" type="button" onclick="navigator.clipboard&&navigator.clipboard.writeText('${jobUrl(job)}').then(()=>{this.textContent='${v.esc(t('copied'))}';}).catch(()=>{prompt('${v.esc(t('copy_prompt'))}', '${jobUrl(job)}');})">${v.esc(t('copy_link'))}</button>
    </aside></div>
    ${v.adHtml(inside)}
    ${related.length ? `<h2>${v.esc(t('related_title'))}</h2><div class="jobs">${related.map(j => v.jobCard(j, nameOf(j.company_id), lang)).join('')}</div>` : ''}
  ` });
});

app.post('/jobs/:id/apply', requireRole('seeker'), upload.single('cv_file'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const job = await db.getJobById(req.params.id);
  if (!job || job.status !== 'open') return res.status(404).send(errPage(req, req.user, t('err_job_unavailable')));
  // A seeker cannot apply to the same job twice (v5).
  if (await db.hasApplied(job.id, req.user.id)) {
    return res.status(400).send(errPage(req, req.user, t('err_already_applied')));
  }
  await db.createApplication({
    job_id: job.id, seeker_id: req.user.id,
    cv_id: req.body.cv_id ? Number(req.body.cv_id) : null,
    cv_file: req.file ? req.file.filename : '',
    phone: (req.body.phone || req.user.phone || '').trim(),
    experience: req.body.experience || '',
    message: req.body.message || '',
  });
  render(req, res, { title: t('applied_title'), user: req.user, body: `<div class="notice">${v.esc(t('applied_notice'))}</div><p><a class="btn" href="/seeker/dashboard">${v.esc(t('my_dashboard'))}</a></p>` });
});

app.post('/jobs/:id/save', requireRole('seeker'), async (req, res) => {
  await db.saveJob(req.user.id, req.params.id);
  res.redirect('/seeker/dashboard');
});

// ---- pricing / subscriptions ----
app.get('/pricing', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const user = await currentUser(req);
  const plans = Object.entries(PLANS).map(([key, p]) => `
    <div class="card plan-card${key === 'unlimited' ? ' popular' : ''}"><h3>${v.esc(i18n.planLabel(key, lang))}</h3><p class="price">${v.esc(i18n.priceText(p.price, lang))}</p>
    <p>${v.esc(i18n.planJobsText(p.limit, lang))}</p>
    ${user && user.role === 'company' && key !== 'free'
      ? `<form method="post" action="/company/subscription/request"><input type="hidden" name="plan" value="${key}"><button class="btn" type="submit">${v.esc(t('request_upgrade'))}</button></form>`
      : ''}</div>`).join('');
  render(req, res, { title: t('pricing_title'), user,
    meta: seo({ description: t('pricing_meta'), path: '/pricing' }),
    body: `
    <h1>${v.esc(t('pricing_h1'))}</h1>
    <div class="notice">${v.esc(t('pricing_note'))}</div>
    <div class="plans">${plans}</div>
    <p>${v.esc(t('pricing_summary'))}</p>
  ` });
});

// ---- public info pages (v5) ----
async function infoPage(req, res, { titleKey, h1Key, metaKey, body }) {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  render(req, res, {
    title: t(titleKey), user: await currentUser(req),
    meta: seo({ description: t(metaKey), path: req.path }),
    body: `
    <section class="page-head"><div class="crumbs"><a href="/">${v.esc(t('nav_home'))}</a> / ${v.esc(t(titleKey))}</div>
    <h1>${v.esc(t(h1Key))}</h1></section>
    <section class="wrap prose" style="padding-bottom:56px">${body}</section>
  ` });
}
app.get('/about', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  infoPage(req, res, { titleKey: 'about_title', h1Key: 'about_h1', metaKey: 'about_meta', body: `
    <p>${v.esc(t('about_p1'))}</p>
    <h2>${v.esc(t('about_how_title'))}</h2><p>${v.esc(t('about_how_p'))}</p>
    <h2>${v.esc(t('about_note_title'))}</h2><p>${v.esc(t('about_note_p'))}</p>` });
});
app.get('/contact', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  infoPage(req, res, { titleKey: 'contact_title', h1Key: 'contact_h1', metaKey: 'contact_meta', body: `
    <p>${v.esc(t('contact_intro'))}</p>
    <h2>${v.esc(t('contact_seeker_title'))}</h2><p>${v.esc(t('contact_seeker_text'))} <a href="/register">${v.esc(t('nav_register_seeker'))}</a>.</p>
    <h2>${v.esc(t('contact_company_title'))}</h2><p>${v.esc(t('contact_company_text'))} <a href="/company/register">${v.esc(t('nav_register_company'))}</a>.</p>
    <p>${v.esc(t('contact_note'))}</p>` });
});
app.get('/privacy', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  infoPage(req, res, { titleKey: 'privacy_title', h1Key: 'privacy_h1', metaKey: 'privacy_meta', body: `
    <h2>${v.esc(t('privacy_collect_title'))}</h2><p>${v.esc(t('privacy_collect_p'))}</p>
    <h2>${v.esc(t('privacy_use_title'))}</h2><p>${v.esc(t('privacy_use_p'))}</p>
    <h2>${v.esc(t('privacy_rights_title'))}</h2><p>${v.esc(t('privacy_rights_p'))}</p>` });
});
app.get('/terms', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  infoPage(req, res, { titleKey: 'terms_title', h1Key: 'terms_h1', metaKey: 'terms_meta', body: `
    <h2>${v.esc(t('terms_jobs_title'))}</h2><p>${v.esc(t('terms_jobs_p'))}</p>
    <h2>${v.esc(t('terms_accounts_title'))}</h2><p>${v.esc(t('terms_accounts_p'))}</p>
    <h2>${v.esc(t('terms_subs_title'))}</h2><p>${v.esc(t('terms_subs_p'))}</p>
    <h2>${v.esc(t('terms_liability_title'))}</h2><p>${v.esc(t('terms_liability_p'))}</p>` });
});

// ---- auth pages ----
function authForm(req, { title, action, extra = '', submit, user }) {
  const lang = langOf(req);
  const t = k => i18n.t(lang, k);
  return v.layout({ title, user, lang,
    switchUrl: i18n.switchUrl(req, lang === 'ar' ? 'en' : 'ar'),
    body: `
    <h1>${v.esc(title)}</h1>
    <form class="card" method="post" action="${action}">
      ${v.input(t('email_label'), 'email', '', 'email', true)}
      ${v.input(t('password_label'), 'password', '', 'password', true)}
      ${extra}
      <button class="btn" type="submit">${v.esc(submit)}</button>
    </form>` });
}

app.get('/login', async (req, res) => {
  const t = tOf(req, res);
  res.send(authForm(req, { title: t('login_seeker_title'), action: '/login', user: await currentUser(req) }));
});
app.get('/company/login', async (req, res) => {
  const t = tOf(req, res);
  res.send(authForm(req, { title: t('login_company_title'), action: '/company/login', user: await currentUser(req) }));
});
app.get('/admin/login', async (req, res) => {
  const t = tOf(req, res);
  res.send(authForm(req, { title: t('login_admin_title'), action: '/admin/login', user: await currentUser(req) }));
});

async function doLogin(req, res, role, redirectTo) {
  const t = tOf(req, res);
  const u = await db.getUserByEmail((req.body.email || '').trim().toLowerCase());
  if (!u || u.role !== role || !(await bcrypt.compare(req.body.password || '', u.password_hash))) {
    const user = await currentUser(req);
    return res.status(401).send(errPage(req, user, t('err_login')));
  }
  req.session.userId = u.id;
  res.redirect(redirectTo);
}
app.post('/login', (req, res) => doLogin(req, res, 'seeker', '/seeker/dashboard'));
app.post('/company/login', (req, res) => doLogin(req, res, 'company', '/company/dashboard'));
app.post('/admin/login', (req, res) => doLogin(req, res, 'admin', '/admin'));

app.get('/register', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  render(req, res, { title: t('register_seeker_title'), user: await currentUser(req), body: `
  <h1>${v.esc(t('register_seeker_title'))}</h1>
  <form class="card" method="post" action="/register">
    ${v.input(t('full_name'), 'name', '', 'text', true)}
    ${v.input(t('apply_phone_label'), 'phone', '', 'tel', true)}
    ${v.input(t('email_label'), 'email', '', 'email', true)}
    ${v.input(t('password_label'), 'password', '', 'password', true)}
    <button class="btn" type="submit">${v.esc(t('create_account'))}</button>
  </form>` });
});

app.post('/register', async (req, res) => {
  const t = tOf(req, res);
  const email = (req.body.email || '').trim().toLowerCase();
  const phone = (req.body.phone || '').trim();
  if (!phone) return res.status(400).send(errPage(req, await currentUser(req), t('err_phone_required')));
  if ((req.body.password || '').length < 8) return res.status(400).send(errPage(req, await currentUser(req), t('err_password_short')));
  if (await db.getUserByEmail(email)) return res.status(400).send(errPage(req, await currentUser(req), t('err_email_taken')));
  const u = await db.createUser({ name: req.body.name, email, phone, password_hash: await hashPw(req.body.password), role: 'seeker' });
  req.session.userId = u.id;
  res.redirect('/seeker/dashboard');
});

app.get('/company/register', async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  render(req, res, { title: t('register_company_title'), user: await currentUser(req), body: `
  <h1>${v.esc(t('register_company_title'))}</h1>
  <form class="card" method="post" action="/company/register">
    ${v.input(t('company_name'), 'company_name', '', 'text', true)}
    ${v.input(t('contact_name'), 'name', '', 'text', true)}
    ${v.input(t('email_label'), 'email', '', 'email', true)}
    ${v.input(t('password_label'), 'password', '', 'password', true)}
    ${v.select(t('field_label'), 'field', v.fieldOptions(lang, t('not_specified')))}
    ${v.select(t('area_label'), 'area', v.areaOptions(lang, t('not_specified')))}
    ${v.input(t('phone_label'), 'phone')}
    <button class="btn" type="submit">${v.esc(t('create_company'))}</button>
  </form>` });
});

app.post('/company/register', async (req, res) => {
  const t = tOf(req, res);
  const email = (req.body.email || '').trim().toLowerCase();
  if ((req.body.password || '').length < 8) return res.status(400).send(errPage(req, await currentUser(req), t('err_password_short')));
  if (await db.getUserByEmail(email)) return res.status(400).send(errPage(req, await currentUser(req), t('err_email_taken')));
  const u = await db.createUser({ name: req.body.name, email, password_hash: await hashPw(req.body.password), role: 'company' });
  await db.createCompany({ user_id: u.id, name: req.body.company_name, field: req.body.field, area: req.body.area, phone: req.body.phone });
  req.session.userId = u.id;
  res.redirect('/company/dashboard');
});

app.get('/logout', (req, res) => req.session.destroy(() => res.redirect('/')));

// ---- seeker dashboard ----
app.get('/seeker/dashboard', requireRole('seeker'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const apps = await db.listApplications({ seekerId: req.user.id });
  const savedIds = await db.listSavedJobs(req.user.id);
  const cvs = await db.listCvs(req.user.id);
  const jobs = await Promise.all([...savedIds].map(id => db.getJobById(id)));
  const appRows = await Promise.all(apps.map(async a => {
    const j = await db.getJobById(a.job_id);
    const co = j && j.company_id ? await db.getCompanyById(j.company_id) : null;
    return `<tr><td>${v.esc(j ? j.title : '')}</td><td>${v.esc(co ? co.name : '')}</td><td>${v.esc(j ? i18n.areaLabel(j.area, lang) : '')}</td><td>${v.esc(i18n.appStatusLabel(a.status, lang))}</td><td>${v.esc(a.created_at)}</td></tr>`;
  }));
  render(req, res, { title: t('seeker_dash_title'), user: req.user, body: `
    <h1>${v.esc(t('my_dashboard'))}</h1>
    <p><a class="btn btn-ghost" href="/seeker/profile">${v.esc(t('edit_profile_btn'))}</a></p>
    <div class="stats"><div class="stat"><b>${apps.length}</b>${v.esc(t('my_apps'))}</div><div class="stat"><b>${savedIds.length}</b>${v.esc(t('saved_jobs'))}</div><div class="stat"><b>${cvs.length}</b>${v.esc(t('my_cvs'))}</div></div>
    <h2>${v.esc(t('my_apps'))}</h2>
    <table><tr><th>${v.esc(t('apps_col_job'))}</th><th>${v.esc(t('apps_col_company'))}</th><th>${v.esc(t('apps_col_location'))}</th><th>${v.esc(t('apps_col_status'))}</th><th>${v.esc(t('apps_col_date'))}</th></tr>${appRows.join('') || `<tr><td colspan="5">${v.esc(t('no_apps'))}</td></tr>`}</table>
    <h2>${v.esc(t('saved_jobs'))}</h2>
    ${jobs.filter(Boolean).map(j => v.jobCard(j, '', lang)).join('') || `<p>${v.esc(t('no_saved'))}</p>`}
    <p><a class="btn" href="/seeker/cvs">${v.esc(t('my_cvs_btn'))}</a></p>
  ` });
});

// ---- seeker profile (v5): edit name, phone, CV link ----
app.get('/seeker/profile', requireRole('seeker'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  render(req, res, { title: t('profile_title'), user: req.user, body: `
  <h1>${v.esc(t('profile_h1'))}</h1>
  ${req.query.saved === '1' ? `<div class="notice">${v.esc(t('profile_saved'))}</div>` : ''}
  <form class="card" method="post" action="/seeker/profile">
    ${v.input(t('full_name'), 'name', req.user.name, 'text', true)}
    ${v.input(t('apply_phone_label'), 'phone', req.user.phone || '', 'tel', true)}
    ${v.input(t('cv_url_label'), 'cv_url', req.user.cv_url || '', 'url')}
    <button class="btn" type="submit">${v.esc(t('update_btn'))}</button>
  </form>
  <p><a href="/seeker/dashboard">${v.esc(t('back_btn'))}</a></p>` });
});

app.post('/seeker/profile', requireRole('seeker'), async (req, res) => {
  const t = tOf(req, res);
  const phone = (req.body.phone || '').trim();
  if (!phone) return res.status(400).send(errPage(req, req.user, t('err_phone_required')));
  await db.updateUser(req.user.id, {
    name: (req.body.name || req.user.name).trim(),
    phone,
    cv_url: (req.body.cv_url || '').trim(),
  });
  res.redirect('/seeker/profile?saved=1');
});

// ---- ATS CV builder ----
app.get('/seeker/cvs', requireRole('seeker'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const cvs = await db.listCvs(req.user.id);
  render(req, res, { title: t('cvs_title'), user: req.user, body: `
    <h1>${v.esc(t('cvs_h1'))}</h1>
    <p><a class="btn" href="/seeker/cvs/new">${v.esc(t('new_cv_btn'))}</a></p>
    ${cvs.map(c => `<div class="card"><h3>${v.esc(c.full_name)} — ${v.esc(c.title)}</h3>
      <p>${v.esc(i18n.areaLabel(c.area, lang))} • ${v.esc(c.email)} • ${v.esc(c.phone)}</p>
      <p>${v.esc(t('cv_skills_h'))}: ${v.esc(c.skills)}</p>
      <p><a class="btn" href="/seeker/cvs/${c.id}">${v.esc(t('cv_preview'))}</a> <a class="btn btn-ghost" href="/seeker/cvs/${c.id}/download">${v.esc(t('cv_download'))}</a>
      <form method="post" action="/seeker/cvs/${c.id}/delete" style="display:inline" onsubmit="return confirm('${v.esc(t('cv_delete_confirm'))}')"><button class="btn btn-danger" type="submit">${v.esc(t('cv_delete'))}</button></form></p></div>`).join('') || `<p>${v.esc(t('no_cvs'))}</p>`}
  ` });
});

app.get('/seeker/cvs/new', requireRole('seeker'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  render(req, res, { title: t('cv_new_title'), user: req.user, body: `
  <h1>${v.esc(t('cv_new_h1'))}</h1>
  <form class="card" method="post" action="/seeker/cvs">
    ${v.input(t('full_name'), 'full_name', req.user.name, 'text', true)}
    ${v.input(t('cv_job_title'), 'title', '', 'text', true)}
    ${v.input(t('email_label'), 'email', req.user.email, 'email', true)}
    ${v.input(t('phone_label'), 'phone')}
    ${v.select(t('area_label'), 'area', v.areaOptions(lang, t('not_specified')))}
    ${v.textarea(t('cv_summary'), 'summary')}
    ${v.textarea(t('cv_skills'), 'skills')}
    ${v.textarea(t('cv_experience'), 'experience')}
    ${v.textarea(t('cv_education'), 'education')}
    ${v.input(t('cv_languages'), 'languages')}
    <button class="btn" type="submit">${v.esc(t('cv_save'))}</button>
  </form>` });
});

app.post('/seeker/cvs', requireRole('seeker'), async (req, res) => {
  const cv = await db.createCv({ seeker_id: req.user.id, ...req.body });
  res.redirect(`/seeker/cvs/${cv.id}`);
});

app.get('/seeker/cvs/:id', requireRole('seeker'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const cv = await db.getCvById(req.params.id);
  if (!cv || cv.seeker_id !== req.user.id) return res.status(404).send(errPage(req, req.user, t('err_cv_missing')));
  const jobs = await db.listJobs({});
  const scored = jobs.map(j => ({ job: j, ...matchScore(cv, j) })).filter(s => s.score != null).sort((a, b) => b.score - a.score).slice(0, 5);
  render(req, res, { title: t('cv_preview'), user: req.user, body: `
    <h1>${v.esc(cv.full_name)}</h1><p class="meta">${v.esc(cv.title)} • ${v.esc(i18n.areaLabel(cv.area, lang))} • ${v.esc(cv.email)} • ${v.esc(cv.phone)}</p>
    <div class="card"><h3>${v.esc(t('cv_summary_h'))}</h3><p>${v.esc(cv.summary)}</p>
    <h3>${v.esc(t('cv_skills_h'))}</h3><p>${v.esc(cv.skills).split(',').map(s => `<span class="tag">${v.esc(s.trim())}</span>`).join('')}</p>
    <h3>${v.esc(t('cv_exp_h'))}</h3><p>${v.esc(cv.experience).replace(/\n/g, '<br>')}</p>
    <h3>${v.esc(t('cv_edu_h'))}</h3><p>${v.esc(cv.education).replace(/\n/g, '<br>')}</p>
    <p>${v.esc(t('cv_langs'))}: ${v.esc(cv.languages)}</p></div>
    <p><a class="btn" href="/seeker/cvs/${cv.id}/download">${v.esc(t('cv_download_clean'))}</a></p>
    <h2>${v.esc(t('cv_match_title'))}</h2>
    ${scored.map(s => `<div class="card"><span class="score">${s.score}%</span> — <a href="/jobs/${s.job.id}">${v.esc(s.job.title)}</a>
      <p>${v.esc(t('cv_matched'))}: ${s.matched.map(k => `<span class="tag">${v.esc(k)}</span>`).join('') || '—'}</p>
      <p>${v.esc(t('cv_missing'))}: ${s.missing.map(k => `<span class="tag">${v.esc(k)}</span>`).join('') || '—'}</p></div>`).join('') || `<p>${v.esc(t('cv_no_jobs'))}</p>`}
  ` });
});

app.get('/seeker/cvs/:id/download', requireRole('seeker'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const cv = await db.getCvById(req.params.id);
  if (!cv || cv.seeker_id !== req.user.id) return res.status(404).send('Not found');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="cv-${cv.id}.html"`);
  res.send(`<!DOCTYPE html><html lang="${lang}" dir="${i18n.dir(lang)}"><head><meta charset="utf-8"><title>CV - ${v.esc(cv.full_name)}</title>
  <style>body{font-family:Arial,sans-serif;max-width:700px;margin:40px auto;line-height:1.8}h1{color:#0a2540;border-bottom:3px solid #c9a227}</style></head>
  <body><h1>${v.esc(cv.full_name)}</h1><p><strong>${v.esc(cv.title)}</strong><br>${v.esc(i18n.areaLabel(cv.area, lang))} | ${v.esc(cv.email)} | ${v.esc(cv.phone)}</p>
  <h2>${v.esc(t('cv_summary_h'))}</h2><p>${v.esc(cv.summary)}</p><h2>${v.esc(t('cv_skills_h'))}</h2><p>${v.esc(cv.skills)}</p>
  <h2>${v.esc(t('cv_exp_h'))}</h2><p>${v.esc(cv.experience).replace(/\n/g, '<br>')}</p><h2>${v.esc(t('cv_edu_h'))}</h2><p>${v.esc(cv.education).replace(/\n/g, '<br>')}</p>
  <p>${v.esc(t('cv_langs'))}: ${v.esc(cv.languages)}</p></body></html>`);
});

app.post('/seeker/cvs/:id/delete', requireRole('seeker'), async (req, res) => {
  const cv = await db.getCvById(req.params.id);
  if (cv && cv.seeker_id === req.user.id) await db.deleteCv(cv.id);
  res.redirect('/seeker/cvs');
});

// ---- company dashboard ----
app.get('/company/dashboard', requireRole('company'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const company = await db.getCompanyByUserId(req.user.id);
  if (!company) return res.redirect('/company/register');
  const jobs = (await db.listJobs({ status: '' })).filter(j => j.company_id === company.id);
  const openCount = jobs.filter(j => j.status === 'open').length;
  const limit = planLimit(company);
  const apps = [];
  for (const j of jobs) apps.push(...(await db.listApplications({ jobId: j.id })));
  render(req, res, { title: t('company_dash_title'), user: req.user, body: `
    <h1>${v.esc(t('company_dash_h1'))} — ${v.esc(company.name)}</h1>
    <p>${v.esc(t('company_status_label'))}: <strong>${v.esc(company.status === 'approved' ? t('status_approved') : company.status === 'rejected' ? t('status_rejected') : t('status_pending'))}</strong>${company.status === 'pending' ? ' — ' + v.esc(t('company_pending_msg')) : company.status === 'rejected' ? ' — ' + v.esc(t('company_rejected_msg')) : ''}</p>
    <div class="stats"><div class="stat"><b>${openCount} / ${limit === Infinity ? '∞' : limit}</b>${v.esc(t('open_jobs_limit'))}</div>
    <div class="stat"><b>${v.esc(i18n.planLabel(company.plan, lang))}</b>${v.esc(t('plan_label'))}</div>
    <div class="stat"><b>${apps.length}</b>${v.esc(t('applicants_count'))}</div></div>
    <p>${v.esc(t('current_plan'))}: ${v.esc(i18n.planLabel(company.plan, lang))}${company.plan_expires_at ? ' — ' + v.esc(t('expires')) + ' ' + v.esc(company.plan_expires_at) : ''} — <a href="/pricing">${v.esc(t('request_upgrade'))}</a></p>
    <p><a class="btn" href="/company/jobs/new">+ ${v.esc(t('post_job_btn'))}</a></p>
    <h2>${v.esc(t('my_jobs'))}</h2>
    ${jobs.map(j => `<div class="card"><h3>${v.esc(j.title)} (${v.esc(i18n.jobStatusLabel(j.status, lang))})${j.featured ? ' ' + v.esc(t('featured_badge')) : ''}</h3>
      <p>${v.esc(i18n.fieldLabel(j.field, lang))} • ${v.esc(i18n.areaLabel(j.area, lang))} • ${v.esc(v.jobTypeLabel(j.job_type, lang))} • ${v.esc(v.relDate(j.created_at, lang))}</p>
      <p><a class="btn" href="/company/jobs/${j.id}/applicants">${v.esc(t('applicants_btn'))}</a>
      ${j.status === 'open'
        ? `<form method="post" action="/company/jobs/${j.id}/close" style="display:inline"><button class="btn btn-ghost" type="submit">${v.esc(t('close_job'))}</button></form>`
        : `<form method="post" action="/company/jobs/${j.id}/reopen" style="display:inline"><button class="btn btn-ghost" type="submit">${v.esc(t('reopen_job'))}</button></form>`}
      <form method="post" action="/company/jobs/${j.id}/feature" style="display:inline"><button class="btn btn-ghost" type="submit">${j.featured ? v.esc(t('unfeature_job')) : v.esc(t('feature_job'))}</button></form>
      <form method="post" action="/company/jobs/${j.id}/delete" style="display:inline" onsubmit="return confirm('${v.esc(t('delete_job_confirm'))}')"><button class="btn btn-danger" type="submit">${v.esc(t('delete_job'))}</button></form></p></div>`).join('') || `<p>${v.esc(t('no_jobs_yet'))}</p>`}
  ` });
});

// Shared post-a-job fields (company form + admin form): title, category,
// location, salary, job type, description, requirements, benefits,
// keywords, job image upload, featured checkbox, submit button.
function jobFormFields(t, lang) {
  return `
    ${v.input(t('job_title_label'), 'title', '', 'text', true)}
    ${v.select(t('field_label'), 'field', v.fieldOptions(lang, t('not_specified')))}
    ${v.select(t('area_label'), 'area', v.areaOptions(lang, t('not_specified')))}
    ${v.select(t('filter_jobtype'), 'job_type', v.jobTypeOptions(lang))}
    ${v.input(t('salary_label'), 'salary')}
    ${v.textarea(t('description_label'), 'description')}
    ${v.textarea(t('requirements_label'), 'requirements')}
    ${v.textarea(t('benefits_label'), 'benefits')}
    ${v.input(t('keywords_ph'), 'keywords')}
    <label>${v.esc(t('job_image_label'))}<input type="file" name="job_image" accept="image/*"><span class="hint">${v.esc(t('job_image_hint'))}</span></label>
    <label class="checkbox"><input type="checkbox" name="featured"> ${v.esc(t('featured_check'))}</label>
    <button class="btn" type="submit">${v.esc(t('publish_btn'))}</button>`;
}

app.get('/company/jobs/new', requireRole('company'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const company = await db.getCompanyByUserId(req.user.id);
  if (!company) return res.redirect('/company/register');
  // A company cannot publish until an admin approves it (v5): the form is
  // shown disabled with a clear message and a link to pricing.
  const approved = company.status === 'approved';
  const gateMsg = approved ? '' : (company.status === 'rejected' ? t('company_rejected_msg') : t('company_pending_msg'));
  render(req, res, { title: t('post_job_title'), user: req.user, body: `
  <h1>${v.esc(t('post_job_h1'))}</h1>
  ${gateMsg ? `<div class="notice">${v.esc(gateMsg)}</div><p>${v.esc(t('post_job_disabled_note'))} <a href="/pricing">${v.esc(t('pricing_title'))}</a></p>` : ''}
  <form class="card" method="post" action="/company/jobs" enctype="multipart/form-data">
    <fieldset ${approved ? '' : 'disabled'} style="border:0;padding:0;margin:0;display:grid;gap:18px">
    ${jobFormFields(t, lang)}
    </fieldset>
  </form>` });
});

app.post('/company/jobs', requireRole('company'), jobImageUpload.single('job_image'), async (req, res) => {
  const t = tOf(req, res);
  const company = await db.getCompanyByUserId(req.user.id);
  if (!company) return res.redirect('/company/register');
  if (company.status !== 'approved') {
    return res.status(403).send(errPage(req, req.user, company.status === 'rejected' ? t('company_rejected_msg') : t('company_pending_msg')));
  }
  const count = await db.countJobsByCompany(company.id);
  if (count >= planLimit(company)) {
    return res.status(403).send(errPage(req, req.user, t('err_plan_limit')));
  }
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : '';
  const job = await db.createJob({ company_id: company.id, ...req.body, featured: req.body.featured === 'on', image_url: imageUrl });
  res.redirect(`/jobs/${job.id}`);
});

app.get('/company/jobs/:id/applicants', requireRole('company'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const job = await db.getJobById(req.params.id);
  const company = await db.getCompanyByUserId(req.user.id);
  if (!job || !company || job.company_id !== company.id) return res.status(404).send(errPage(req, req.user, t('err_not_found')));
  const apps = await db.listApplications({ jobId: job.id });
  const rows = await Promise.all(apps.map(async a => {
    const s = await db.getUserById(a.seeker_id);
    const cv = a.cv_id ? await db.getCvById(a.cv_id) : null;
    return `<tr><td>${v.esc(s ? s.name : '')}<br>${v.esc(s ? s.email : '')}</td>
      <td>${v.esc(a.phone || (s ? s.phone : '') || '—')}</td>
      <td>${v.esc(a.experience || '—')}</td>
      <td>${cv ? v.esc(cv.full_name) + ' — ' + v.esc(cv.title) : (a.cv_file ? v.esc(t('uploaded_cv')) + ': ' + v.esc(a.cv_file) : (s && s.cv_url ? `<a href="${v.esc(s.cv_url)}" target="_blank" rel="noopener">${v.esc(t('cv_url_label'))}</a>` : '—'))}</td>
      <td>${v.esc(a.message)}</td><td>${v.esc(i18n.appStatusLabel(a.status, lang))}</td>
      <td><form method="post" action="/admin/applications/${a.id}/status" style="display:inline"><select name="status">${v.appStatusOptions(lang).map(([val, label]) => `<option value="${val}" ${val === a.status ? 'selected' : ''}>${v.esc(label)}</option>`).join('')}</select><button class="btn btn-ghost" type="submit">${v.esc(t('update_btn'))}</button></form></td></tr>`;
  }));
  render(req, res, { title: t('applicants_title'), user: req.user, body: `
    <h1>${v.esc(t('applicants_title'))} — ${v.esc(job.title)}</h1>
    <table><tr><th>${v.esc(t('apps_col_applicant'))}</th><th>${v.esc(t('apply_phone_label'))}</th><th>${v.esc(t('apply_exp_label'))}</th><th>${v.esc(t('apps_col_cv'))}</th><th>${v.esc(t('apps_col_message'))}</th><th>${v.esc(t('apps_col_status'))}</th><th>${v.esc(t('apps_col_action'))}</th></tr>${rows.join('') || `<tr><td colspan="7">${v.esc(t('no_applicants'))}</td></tr>`}</table>
    <p><a href="/company/dashboard">${v.esc(t('back_company_dash'))}</a></p>` });
});

// Note: applicant status update is shared with admin; companies may also update
// their own applicants via the same endpoint (checked below).
app.post('/company/jobs/:id/close', requireRole('company'), async (req, res) => {
  const t = tOf(req, res);
  const company = await db.getCompanyByUserId(req.user.id);
  const job = await db.getJobById(req.params.id);
  if (!job || !company || job.company_id !== company.id) return res.status(404).send(errPage(req, req.user, t('err_not_found')));
  await db.updateJob(req.params.id, { status: 'closed' });
  res.redirect('/company/dashboard');
});
app.post('/company/jobs/:id/reopen', requireRole('company'), async (req, res) => {
  const t = tOf(req, res);
  const company = await db.getCompanyByUserId(req.user.id);
  const job = await db.getJobById(req.params.id);
  if (!job || !company || job.company_id !== company.id) return res.status(404).send(errPage(req, req.user, t('err_not_found')));
  const openCount = await db.countJobsByCompany(company.id);
  if (job.status !== 'open' && openCount >= planLimit(company)) {
    return res.status(403).send(errPage(req, req.user, t('err_plan_limit')));
  }
  await db.updateJob(req.params.id, { status: 'open' });
  res.redirect('/company/dashboard');
});
app.post('/company/jobs/:id/feature', requireRole('company'), async (req, res) => {
  const t = tOf(req, res);
  const company = await db.getCompanyByUserId(req.user.id);
  const job = await db.getJobById(req.params.id);
  if (!job || !company || job.company_id !== company.id) return res.status(404).send(errPage(req, req.user, t('err_not_found')));
  await db.updateJob(req.params.id, { featured: !job.featured });
  res.redirect('/company/dashboard');
});
app.post('/company/jobs/:id/delete', requireRole('company'), async (req, res) => {
  await db.deleteJob(req.params.id);
  res.redirect('/company/dashboard');
});

app.post('/company/subscription/request', requireRole('company'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const company = await db.getCompanyByUserId(req.user.id);
  if (!company) return res.redirect('/company/register');
  const plan = req.body.plan === 'unlimited' ? 'unlimited' : 'basic';
  await db.createSubscriptionRequest(company.id, plan);
  render(req, res, { title: t('sub_req_sent_title'), user: req.user, body: `<div class="notice">${v.esc(t('sub_req_sent'))}</div><p><a href="/company/dashboard">${v.esc(t('back_btn'))}</a></p>` });
});

// ---- admin dashboard ----
app.get('/admin', requireRole('admin'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const c = await db.counts();
  const jobs = await db.listJobs({ status: '' });
  const companies = await db.listCompanies();
  const seekers = await db.listUsers('seeker');
  const reqs = await db.listSubscriptionRequests();
  const ads = await db.listAds();
  const apps = await db.listApplications({});
  const alerts = await db.listAlerts();
  render(req, res, { title: t('admin_title'), user: req.user, body: `
    <h1>${v.esc(t('admin_h1'))}</h1>
    <p><a class="btn" href="/admin/jobs/new">+ ${v.esc(t('post_job_btn'))}</a></p>
    <div class="stats">
      <div class="stat"><b>${c.jobs}</b><span>${v.esc(t('stat_jobs'))}</span></div><div class="stat"><b>${c.applications}</b><span>${v.esc(t('stat_apps'))}</span></div>
      <div class="stat"><b>${c.companies}</b><span>${v.esc(t('stat_companies'))}</span></div><div class="stat"><b>${c.seekers}</b><span>${v.esc(t('stat_seekers'))}</span></div>
      <div class="stat"><b>${c.cvs}</b><span>${v.esc(t('stat_cvs'))}</span></div><div class="stat"><b>${c.ads}</b><span>${v.esc(t('stat_ads'))}</span></div>
      <div class="stat"><b>${alerts.length}</b><span>${v.esc(t('stat_alert_subs'))}</span></div>
    </div>
    <h2>${v.esc(t('alerts_title'))} (${alerts.length})</h2>
    <div class="notice">${v.esc(t('admin_alerts_note'))}</div>
    <div class="table-wrap"><table><tr><th>${v.esc(t('admin_alerts_name'))}</th><th>${v.esc(t('admin_alerts_email'))}</th><th>${v.esc(t('field_label'))}</th><th>${v.esc(t('area_label'))}</th><th>${v.esc(t('admin_alerts_date'))}</th><th>${v.esc(t('admin_alerts_action'))}</th></tr>
    ${alerts.map(a => `<tr><td>${v.esc(a.name)}</td><td>${v.esc(a.email)}</td><td>${v.esc(i18n.fieldLabel(a.field, lang) || '—')}</td><td>${v.esc(i18n.areaLabel(a.area, lang) || '—')}</td><td>${v.esc(a.created_at)}</td><td><form method="post" action="/admin/alerts/${a.id}/delete" style="display:inline" onsubmit="return confirm('${v.esc(t('delete_sub_confirm'))}')"><button class="btn btn-danger" type="submit">${v.esc(t('cv_delete'))}</button></form></td></tr>`).join('') || `<tr><td colspan="6">${v.esc(t('no_subs'))}</td></tr>`}</table></div>
    <h2>${v.esc(t('admin_sub_reqs'))}</h2>
    <table><tr><th>${v.esc(t('admin_sub_company'))}</th><th>${v.esc(t('admin_sub_plan'))}</th><th>${v.esc(t('admin_sub_status'))}</th><th>${v.esc(t('apps_col_action'))}</th></tr>
    ${await Promise.all(reqs.map(async r => {
      const co = await db.getCompanyById(r.company_id);
      return `<tr><td>${v.esc(co ? co.name : '')}</td><td>${v.esc(i18n.planLabel(r.plan, lang))}</td><td>${v.esc(i18n.subStatusLabel(r.status, lang))}</td>
      <td>${r.status === 'pending' ? `<form method="post" action="/admin/subscriptions/${r.id}/approve" style="display:inline"><button class="btn" type="submit">${v.esc(t('admin_approve'))}</button></form>
      <form method="post" action="/admin/subscriptions/${r.id}/reject" style="display:inline"><button class="btn btn-danger" type="submit">${v.esc(t('admin_reject'))}</button></form>` : '—'}</td></tr>`;
    })).then(x => x.join('')) || `<tr><td colspan="4">${v.esc(t('no_reqs'))}</td></tr>`}</table>
    <h2>${v.esc(t('admin_ads_title'))}</h2>
    <p><a class="btn" href="/admin/ads">${v.esc(t('admin_ads_manage'))}</a></p>
    ${ads.map(a => `<div class="card">${v.esc(i18n.adSlotLabel(a.slot, lang))} — <strong>${v.esc(a.title)}</strong> (${a.active ? v.esc(t('ads_active')) : v.esc(t('ads_paused'))})</div>`).join('') || `<p>${v.esc(t('no_ads'))}</p>`}
    <h2>${v.esc(t('admin_companies'))}</h2>
    <table><tr><th>${v.esc(t('admin_sub_company'))}</th><th>${v.esc(t('plan_label'))}</th><th>${v.esc(t('admin_comp_expires'))}</th><th>${v.esc(t('company_status_label'))}</th><th>${v.esc(t('apps_col_action'))}</th></tr>
    ${companies.map(co => {
      const st = co.status || 'approved';
      const stLabel = st === 'approved' ? t('status_approved') : st === 'rejected' ? t('status_rejected') : t('status_pending');
      const actions = st === 'pending'
        ? `<form method="post" action="/admin/companies/${co.id}/approve" style="display:inline"><button class="btn" type="submit">${v.esc(t('admin_approve_btn'))}</button></form>
           <form method="post" action="/admin/companies/${co.id}/reject" style="display:inline"><button class="btn btn-danger" type="submit">${v.esc(t('admin_reject_btn'))}</button></form>`
        : '—';
      return `<tr><td>${v.esc(co.name)}</td><td>${v.esc(i18n.planLabel(co.plan, lang))}</td><td>${v.esc(co.plan_expires_at || '')}</td><td>${v.esc(stLabel)}</td><td>${actions}</td></tr>`;
    }).join('') || `<tr><td colspan="5">${v.esc(t('no_companies'))}</td></tr>`}</table>
    <h2>${v.esc(t('admin_jobs_title'))}</h2>
    <div class="table-wrap"><table><tr><th>${v.esc(t('apps_col_job'))}</th><th>${v.esc(t('apps_col_status'))}</th><th>${v.esc(t('admin_job_featured'))}</th><th>${v.esc(t('apps_col_action'))}</th></tr>
    ${jobs.map(j => `<tr><td>${v.esc(j.title)}</td><td>${v.esc(i18n.jobStatusLabel(j.status, lang))}</td><td>${j.featured ? '◆ ' + v.esc(t('admin_yes')) : v.esc(t('admin_no'))}</td><td><form method="post" action="/admin/jobs/${j.id}/feature" style="display:inline"><button class="btn btn-ghost" type="submit">${j.featured ? v.esc(t('unfeature_job')) : v.esc(t('feature_job'))}</button></form> <form method="post" action="/admin/jobs/${j.id}/delete" style="display:inline" onsubmit="return confirm('${v.esc(t('delete_job_confirm'))}')"><button class="btn btn-danger" type="submit">${v.esc(t('delete_job'))}</button></form></td></tr>`).join('') || `<tr><td colspan="4">${v.esc(t('no_jobs_yet'))}</td></tr>`}</table></div>
    <h2>${v.esc(t('admin_seekers'))}</h2>
    <p>${seekers.map(s => v.esc(s.name) + ' (' + v.esc(s.email) + ')').join('<br>') || v.esc(t('no_seekers'))}</p>
    <h2>${v.esc(t('admin_apps_title'))} (${apps.length})</h2>
    <table><tr><th>${v.esc(t('apps_col_job'))}</th><th>${v.esc(t('apps_col_applicant'))}</th><th>${v.esc(t('apps_col_status'))}</th></tr>
    ${await Promise.all(apps.slice(0, 50).map(async a => {
      const j = await db.getJobById(a.job_id); const s = await db.getUserById(a.seeker_id);
      return `<tr><td>${v.esc(j ? j.title : '')}</td><td>${v.esc(s ? s.name : '')}</td><td>${v.esc(i18n.appStatusLabel(a.status, lang))}</td></tr>`;
    })).then(x => x.join(''))}</table>
  ` });
});

// ---- admin: post a job as the platform company (v6) ----
// The job is created under "Hiring Job in Abu Dhabi" (ahmed.zalat1818@gmail.com).
// Looked up by email; created ONCE only when it does not exist yet — never
// a duplicate. The system account is never signed into directly: its
// password is a random value nobody knows.
const PLATFORM_COMPANY_EMAIL = 'ahmed.zalat1818@gmail.com';
async function ensurePlatformCompany() {
  const user = await db.getUserByEmail(PLATFORM_COMPANY_EMAIL);
  if (user && user.role === 'company') {
    const existing = await db.getCompanyByUserId(user.id);
    if (existing) return existing;
  }
  if (user) throw new Error('Platform email is registered under a different role');
  const companyUser = await db.createUser({
    name: 'Ahmed Zalat', email: PLATFORM_COMPANY_EMAIL,
    password_hash: await hashPw(crypto.randomBytes(32).toString('hex')),
    role: 'company', phone: '',
  });
  const company = await db.createCompany({
    user_id: companyUser.id, name: 'Hiring Job in Abu Dhabi',
    field: 'أخرى', area: 'أبوظبي المدينة', phone: '',
  });
  await db.updateCompanyStatus(company.id, 'approved');
  await db.updateCompanyPlan(company.id, 'unlimited', '2026-12-31');
  return { ...company, status: 'approved', plan: 'unlimited', plan_expires_at: '2026-12-31' };
}

app.get('/admin/jobs/new', requireRole('admin'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  render(req, res, { title: t('post_job_title'), user: req.user, body: `
  <h1>${v.esc(t('post_job_h1'))}</h1>
  <p>${v.esc(t('admin_post_job_note'))}</p>
  <form class="card" method="post" action="/admin/jobs/new" enctype="multipart/form-data">
    ${jobFormFields(t, lang)}
  </form>` });
});

app.post('/admin/jobs/new', requireRole('admin'), jobImageUpload.single('job_image'), async (req, res) => {
  const t = tOf(req, res);
  let company;
  try {
    company = await ensurePlatformCompany();
  } catch (e) {
    return res.status(500).send(errPage(req, req.user, e.message || t('err_request')));
  }
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : '';
  const job = await db.createJob({ company_id: company.id, ...req.body, featured: req.body.featured === 'on', image_url: imageUrl });
  res.redirect(`/jobs/${job.id}`);
});

app.get('/admin/ads', requireRole('admin'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const ads = await db.listAds();
  const slotOptions = [['banner', t('ad_slot_banner')], ['between_jobs', t('ad_slot_between')], ['inside_job', t('ad_slot_inside')]];
  render(req, res, { title: t('ads_page_title'), user: req.user, body: `
    <h1>${v.esc(t('ads_page_title'))}</h1>
    <form class="card" method="post" action="/admin/ads">
      ${v.select(t('ads_position'), 'slot', slotOptions)}
      ${v.input(t('ads_title_label'), 'title', '', 'text', true)}
      ${v.textarea(t('ads_content'), 'content')}
      ${v.input(t('ads_link'), 'link')}
      <button class="btn" type="submit">${v.esc(t('ads_add'))}</button>
    </form>
    ${ads.map(a => `<div class="card"><strong>${v.esc(i18n.adSlotLabel(a.slot, lang))}</strong> — ${v.esc(a.title)} (${a.active ? v.esc(t('ads_active')) : v.esc(t('ads_paused'))})
      <form method="post" action="/admin/ads/${a.id}/toggle" style="display:inline"><button class="btn btn-ghost" type="submit">${v.esc(t('ads_toggle'))}</button></form>
      <form method="post" action="/admin/ads/${a.id}/delete" style="display:inline"><button class="btn btn-danger" type="submit">${v.esc(t('cv_delete'))}</button></form></div>`).join('') || `<p>${v.esc(t('no_ads'))}</p>`}
  ` });
});
app.post('/admin/ads', requireRole('admin'), async (req, res) => {
  await db.createAd(req.body);
  res.redirect('/admin/ads');
});
app.post('/admin/ads/:id/delete', requireRole('admin'), async (req, res) => {
  await db.deleteAd(req.params.id); res.redirect('/admin/ads');
});
app.post('/admin/ads/:id/toggle', requireRole('admin'), async (req, res) => {
  await db.toggleAd(req.params.id); res.redirect('/admin/ads');
});

app.post('/admin/companies/:id/approve', requireRole('admin'), async (req, res) => {
  await db.updateCompanyStatus(req.params.id, 'approved');
  res.redirect('/admin');
});
app.post('/admin/companies/:id/reject', requireRole('admin'), async (req, res) => {
  await db.updateCompanyStatus(req.params.id, 'rejected');
  res.redirect('/admin');
});
app.post('/admin/subscriptions/:id/approve', requireRole('admin'), async (req, res) => {
  const r = await db.updateSubscriptionRequest(req.params.id, 'approved');
  if (r) {
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await db.updateCompanyPlan(r.company_id, r.plan, expires);
  }
  res.redirect('/admin');
});
app.post('/admin/subscriptions/:id/reject', requireRole('admin'), async (req, res) => {
  await db.updateSubscriptionRequest(req.params.id, 'rejected');
  res.redirect('/admin');
});
app.post('/admin/jobs/:id/delete', requireRole('admin'), async (req, res) => {
  await db.deleteJob(req.params.id); res.redirect('/admin');
});
app.post('/admin/jobs/:id/feature', requireRole('admin'), async (req, res) => {
  const job = await db.getJobById(req.params.id);
  if (job) await db.updateJob(req.params.id, { featured: !job.featured });
  res.redirect('/admin');
});
app.post('/admin/alerts/:id/delete', requireRole('admin'), async (req, res) => {
  await db.deleteAlert(req.params.id); res.redirect('/admin');
});
app.post('/admin/applications/:id/status', async (req, res) => {
  const u = await currentUser(req);
  if (!u || (u.role !== 'admin' && u.role !== 'company')) return res.redirect('/login');
  await db.updateApplicationStatus(req.params.id, req.body.status);
  res.redirect(u.role === 'admin' ? '/admin' : '/company/dashboard');
});

// ---- health + SEO: robots + sitemap ----
app.get('/health', (req, res) => res.json({ ok: true, db: db.usePg ? 'postgres' : 'memory' }));
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain');
  res.send(`User-agent: *\nAllow: /\nSitemap: ${BASE_URL}/sitemap.xml\n`);
});
app.get('/sitemap.xml', async (_req, res) => {
  const jobs = await db.listJobs({});
  const urls = [
    { loc: `${BASE_URL}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${BASE_URL}/jobs`, changefreq: 'daily', priority: '0.9' },
    { loc: `${BASE_URL}/pricing`, changefreq: 'monthly', priority: '0.5' },
    ...jobs.map(j => ({
      loc: jobUrl(j),
      lastmod: v.isoDate(j.created_at),
      changefreq: 'weekly',
      priority: j.featured ? '0.8' : '0.7',
    })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map(u => `  <url><loc>${v.esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`).join('\n') +
    `\n</urlset>`;
  res.type('application/xml');
  res.send(xml);
});
app.get('/uploads/:file', (req, res) => {
  const f = path.join(__dirname, 'uploads', path.basename(req.params.file));
  if (fs.existsSync(f)) return res.sendFile(f);
  res.status(404).send('Not found');
});

// 404 page (v5) — every unknown path, in both languages.
app.use(async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  res.status(404).send(v.layout({
    title: t('not_found_title'), user: await currentUser(req), lang,
    switchUrl: i18n.switchUrl(req, lang === 'ar' ? 'en' : 'ar'),
    meta: { description: t('not_found_p'), canonical: BASE_URL + req.path, ogType: 'website' },
    body: `<section class="page-head"><h1>${v.esc(t('not_found_h1'))}</h1><p>${v.esc(t('not_found_p'))}</p></section>
    <p><a class="btn" href="/">${v.esc(t('nav_home'))}</a> <a class="btn btn-ghost" href="/jobs">${v.esc(t('nav_jobs'))}</a></p>`,
  }));
});

app.use((err, req, res, _next) => {
  console.error(err);
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  res.status(400).send(v.layout({
    title: t('error_title'), user: null, lang,
    switchUrl: i18n.switchUrl(req, lang === 'ar' ? 'en' : 'ar'),
    body: `<div class="error">${v.esc(err.message || t('err_request'))}</div><p><a href="/">${v.esc(t('back_home'))}</a></p>`,
  }));
});

if (require.main === module) {
  db.init()
    .then(() => app.listen(PORT, () => console.log(`Hiring Job in Abu Dhabi listening on :${PORT} (db=${db.usePg ? 'postgres' : 'memory'})`)))
    .catch(e => { console.error('Failed to start:', e); process.exit(1); });
}
module.exports = app;
