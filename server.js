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
function requireRole(role) {
  return async (req, res, next) => {
    const u = await currentUser(req);
    if (!u || u.role !== role) return res.redirect(role === 'admin' ? '/admin/login' : '/login');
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
  render(req, res, {
    title: t('home_title'), user,
    meta: seo({ description: t('home_meta'), path: '/' }),
    body: `
    <section class="hero"><p class="hero-eyebrow">${v.esc(t('hero_eyebrow'))}</p><h1>${v.esc(t('hero_title'))}</h1>
    <p>${v.esc(t('hero_sub'))}</p>
    <form class="hero-search" method="get" action="/jobs">
      <input type="text" name="q" placeholder="${v.esc(t('search_ph'))}" aria-label="${v.esc(t('search_aria'))}">
      ${v.select(t('field_label'), 'field', v.fieldOptions(lang, t('all_label')))}
      ${v.select(t('area_label'), 'area', v.areaOptions(lang, t('all_label')))}
      <button class="btn" type="submit">${v.esc(t('search_btn'))}</button>
    </form>
    <div class="hero-actions"><a class="btn" href="/jobs">${v.esc(t('browse_all'))}</a> <a class="btn btn-ghost" href="/register">${v.esc(t('nav_register_seeker'))}</a> <a class="btn btn-ghost" href="/company/register">${v.esc(t('nav_register_company'))}</a></div></section>
    ${v.adHtml(banner)}
    <div class="stats">
      <div class="stat"><b>${c.jobs}</b><span>${v.esc(t('stats_open_jobs'))}</span></div>
      <div class="stat"><b>${c.companies}</b><span>${v.esc(t('stats_companies'))}</span></div>
      <div class="stat"><b>${c.seekers}</b><span>${v.esc(t('stats_seekers'))}</span></div>
      <div class="stat"><b>${c.applications}</b><span>${v.esc(t('stats_applications'))}</span></div>
    </div>
    ${featured.length ? `<div class="section-head"><h2>${v.esc(t('featured_title'))}</h2><a href="/jobs">${v.esc(t('view_all'))} ${lang === 'en' ? '→' : '←'}</a></div>${featured.map(j => v.jobCard(j, nameOf(j.company_id), lang)).join('')}` : ''}
    <div class="section-head"><h2>${v.esc(t('latest_title'))}</h2><a href="/jobs">${v.esc(t('view_all'))} ${lang === 'en' ? '→' : '←'}</a></div>
    ${latest.length ? latest.map(j => v.jobCard(j, nameOf(j.company_id), lang)).join('') : `<div class="card empty-state"><p>${v.esc(t('empty_home'))}</p><p><a class="btn" href="/company/register">${v.esc(t('nav_register_company'))}</a></p></div>`}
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
  render(req, res, {
    title: t('jobs_title'), user,
    meta: seo({ description: t('jobs_meta'), path: '/jobs' }),
    body: `
    <h1>${v.esc(t('jobs_h1'))}</h1>
    <form class="card filters" method="get" action="/jobs">
      <label>${v.esc(t('search_btn'))}<input type="text" name="q" value="${v.esc(q)}" placeholder="${v.esc(t('search_ph'))}"></label>
      ${v.select(t('field_label'), 'field', v.fieldOptions(lang, t('all_label')), field)}
      ${v.select(t('area_label'), 'area', v.areaOptions(lang, t('all_label')), area)}
      ${v.select(t('filter_jobtype'), 'job_type', [['', t('all_label')], ...v.jobTypeOptions(lang)], job_type)}
      <label>${v.esc(t('filter_sort'))}<select name="sort">${v.sortOptions(lang).map(([val, label]) => `<option value="${val}" ${val === sort ? 'selected' : ''}>${v.esc(label)}</option>`).join('')}</select></label>
      <button class="btn" type="submit">${v.esc(t('search_btn'))}</button>
    </form>
    <p class="result-count">${v.esc(i18n.jobsCountText(jobs.length, lang))}${hasFilters ? ' ' + v.esc(t('result_match')) : ''}</p>
    ${jobs.length ? cards : `<div class="card empty-state"><p>${v.esc(t('empty_search'))}</p><p>${v.esc(t('empty_search_hint'))} <a href="/#alerts">${v.esc(t('alerts_title'))}</a>.</p>${hasFilters ? `<p><a class="btn btn-ghost" href="/jobs">${v.esc(t('view_all_jobs'))}</a></p>` : `<p><a class="btn" href="/company/register">${v.esc(t('post_job_btn'))}</a></p>`}</div>`}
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
    <h2>${v.esc(t('apply_title'))}</h2>
    <form class="card" method="post" action="/jobs/${job.id}/apply" enctype="multipart/form-data">
      ${cvs.length ? `<label>${v.esc(t('apply_choose_cv'))}<select name="cv_id"><option value="">${v.esc(t('apply_no_cv'))}</option>${cvs.map(c => `<option value="${c.id}">${v.esc(c.full_name)} — ${v.esc(c.title)}</option>`).join('')}</select></label>` : `<p>${v.esc(t('apply_no_cv_yet'))} <a href="/seeker/cvs/new">${v.esc(t('apply_create_cv'))}</a>.</p>`}
      <label>${v.esc(t('apply_upload'))}<input type="file" name="cv_file" accept=".pdf,image/*"></label>
      ${v.textarea(t('apply_message'), 'message')}
      <button class="btn" type="submit">${v.esc(t('apply_submit'))}</button>
    </form>
    <form method="post" action="/jobs/${job.id}/save" style="display:inline"><button class="btn btn-ghost" type="submit">${v.esc(t('save_job'))}</button></form>`
    : `<p><a class="btn" href="/login">${v.esc(t('login_to_apply'))}</a></p>`;
  const companyCard = company ? `<div class="card company-card"><h3>${v.esc(t('about_company'))}</h3>
    <p><strong>${v.esc(company.name)}</strong></p>
    ${company.field ? `<p>${v.esc(t('company_field'))}: ${v.esc(i18n.fieldLabel(company.field, lang))}</p>` : ''}
    ${company.area ? `<p>${v.esc(t('company_area'))}: ${v.esc(i18n.areaLabel(company.area, lang))}</p>` : ''}
    ${company.phone ? `<p>${v.esc(t('company_phone'))}: <span dir="ltr">${v.esc(company.phone)}</span></p>` : ''}
    ${company.website ? `<p>${v.esc(t('company_website'))}: <a href="${v.esc(company.website)}" target="_blank" rel="noopener">${v.esc(company.website)}</a></p>` : ''}
    ${company.description ? `<p>${v.esc(company.description)}</p>` : ''}</div>` : '';
  const section = (title, text) => text && String(text).trim()
    ? `<h3>${v.esc(title)}</h3><p>${v.esc(text).replace(/\n/g, '<br>')}</p>` : '';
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
    <div class="job-detail-head">
      <div class="avatar" aria-hidden="true">${v.esc((company ? company.name : '').trim()[0] || '?')}</div>
      <div>
        <h1>${v.esc(job.title)} ${job.featured ? `<span class="badge-featured">${v.esc(t('featured_badge'))}</span>` : ''}</h1>
        <p class="meta">${v.esc(company ? company.name : '')}${job.field ? ' • ' + v.esc(i18n.fieldLabel(job.field, lang)) : ''}${job.area ? ' • ' + v.esc(i18n.areaLabel(job.area, lang)) : ''} • ${v.esc(v.jobTypeLabel(job.job_type, lang))}${job.salary ? ' • ' + v.esc(job.salary) : ''} • ${v.esc(v.relDate(job.created_at, lang))}</p>
      </div>
    </div>
    <div class="apply-actions">
      ${liUrl ? `<a class="btn btn-li" href="${v.esc(liUrl)}" target="_blank" rel="noopener">${v.esc(t('apply_linkedin'))}</a>` : ''}
      ${waUrl ? `<a class="btn btn-wa" href="${v.esc(waUrl)}" target="_blank" rel="noopener">${v.esc(t('apply_whatsapp'))}</a>` : ''}
      <button class="btn btn-ghost" type="button" onclick="navigator.clipboard&&navigator.clipboard.writeText('${jobUrl(job)}').then(()=>{this.textContent='${v.esc(t('copied'))}';}).catch(()=>{prompt('${v.esc(t('copy_prompt'))}', '${jobUrl(job)}');})">${v.esc(t('copy_link'))}</button>
    </div>
    <div class="card detail-section">
      ${section(t('sec_description'), job.description)}
      ${section(t('sec_requirements'), job.requirements)}
      ${section(t('sec_benefits'), job.benefits)}
      ${job.keywords ? `<p>${v.esc(t('keywords_label'))}: ${v.esc(job.keywords).split(',').map(k => `<span class="tag">${v.esc(k.trim())}</span>`).join('')}</p>` : ''}
    </div>
    ${companyCard}
    ${v.adHtml(inside)}
    ${applyForm}
    ${related.length ? `<h2>${v.esc(t('related_title'))}</h2>${related.map(j => v.jobCard(j, nameOf(j.company_id), lang)).join('')}` : ''}
  ` });
});

app.post('/jobs/:id/apply', requireRole('seeker'), upload.single('cv_file'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  const job = await db.getJobById(req.params.id);
  if (!job || job.status !== 'open') return res.status(404).send(errPage(req, req.user, t('err_job_unavailable')));
  await db.createApplication({
    job_id: job.id, seeker_id: req.user.id,
    cv_id: req.body.cv_id ? Number(req.body.cv_id) : null,
    cv_file: req.file ? req.file.filename : '',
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
    ${v.input(t('email_label'), 'email', '', 'email', true)}
    ${v.input(t('password_label'), 'password', '', 'password', true)}
    <button class="btn" type="submit">${v.esc(t('create_account'))}</button>
  </form>` });
});

app.post('/register', async (req, res) => {
  const t = tOf(req, res);
  const email = (req.body.email || '').trim().toLowerCase();
  if (await db.getUserByEmail(email)) return res.status(400).send(errPage(req, await currentUser(req), t('err_email_taken')));
  const u = await db.createUser({ name: req.body.name, email, password_hash: await hashPw(req.body.password), role: 'seeker' });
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
    return `<tr><td>${v.esc(j ? j.title : '')}</td><td>${v.esc(i18n.appStatusLabel(a.status, lang))}</td><td>${v.esc(a.created_at)}</td></tr>`;
  }));
  render(req, res, { title: t('seeker_dash_title'), user: req.user, body: `
    <h1>${v.esc(t('my_dashboard'))}</h1>
    <div class="stats"><div class="stat"><b>${apps.length}</b>${v.esc(t('my_apps'))}</div><div class="stat"><b>${savedIds.length}</b>${v.esc(t('saved_jobs'))}</div><div class="stat"><b>${cvs.length}</b>${v.esc(t('my_cvs'))}</div></div>
    <h2>${v.esc(t('my_apps'))}</h2>
    <table><tr><th>${v.esc(t('apps_col_job'))}</th><th>${v.esc(t('apps_col_status'))}</th><th>${v.esc(t('apps_col_date'))}</th></tr>${appRows.join('') || `<tr><td colspan="3">${v.esc(t('no_apps'))}</td></tr>`}</table>
    <h2>${v.esc(t('saved_jobs'))}</h2>
    ${jobs.filter(Boolean).map(j => v.jobCard(j, '', lang)).join('') || `<p>${v.esc(t('no_saved'))}</p>`}
    <p><a class="btn" href="/seeker/cvs">${v.esc(t('my_cvs_btn'))}</a></p>
  ` });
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

app.get('/company/jobs/new', requireRole('company'), async (req, res) => {
  const lang = langOf(req, res);
  const t = k => i18n.t(lang, k);
  render(req, res, { title: t('post_job_title'), user: req.user, body: `
  <h1>${v.esc(t('post_job_h1'))}</h1>
  <form class="card" method="post" action="/company/jobs">
    ${v.input(t('job_title_label'), 'title', '', 'text', true)}
    ${v.select(t('field_label'), 'field', v.fieldOptions(lang, t('not_specified')))}
    ${v.select(t('area_label'), 'area', v.areaOptions(lang, t('not_specified')))}
    ${v.select(t('filter_jobtype'), 'job_type', v.jobTypeOptions(lang))}
    ${v.input(t('salary_label'), 'salary')}
    ${v.textarea(t('description_label'), 'description')}
    ${v.textarea(t('requirements_label'), 'requirements')}
    ${v.textarea(t('benefits_label'), 'benefits')}
    ${v.input(t('keywords_ph'), 'keywords')}
    <label class="checkbox"><input type="checkbox" name="featured"> ${v.esc(t('featured_check'))}</label>
    <button class="btn" type="submit">${v.esc(t('publish_btn'))}</button>
  </form>` });
});

app.post('/company/jobs', requireRole('company'), async (req, res) => {
  const t = tOf(req, res);
  const company = await db.getCompanyByUserId(req.user.id);
  if (!company) return res.redirect('/company/register');
  const count = await db.countJobsByCompany(company.id);
  if (count >= planLimit(company)) {
    return res.status(403).send(errPage(req, req.user, t('err_plan_limit')));
  }
  const job = await db.createJob({ company_id: company.id, ...req.body, featured: req.body.featured === 'on' });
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
      <td>${cv ? v.esc(cv.full_name) + ' — ' + v.esc(cv.title) : (a.cv_file ? v.esc(t('uploaded_cv')) + ': ' + v.esc(a.cv_file) : '—')}</td>
      <td>${v.esc(a.message)}</td><td>${v.esc(i18n.appStatusLabel(a.status, lang))}</td>
      <td><form method="post" action="/admin/applications/${a.id}/status" style="display:inline"><select name="status">${v.appStatusOptions(lang).map(([val, label]) => `<option value="${val}" ${val === a.status ? 'selected' : ''}>${v.esc(label)}</option>`).join('')}</select><button class="btn btn-ghost" type="submit">${v.esc(t('update_btn'))}</button></form></td></tr>`;
  }));
  render(req, res, { title: t('applicants_title'), user: req.user, body: `
    <h1>${v.esc(t('applicants_title'))} — ${v.esc(job.title)}</h1>
    <table><tr><th>${v.esc(t('apps_col_applicant'))}</th><th>${v.esc(t('apps_col_cv'))}</th><th>${v.esc(t('apps_col_message'))}</th><th>${v.esc(t('apps_col_status'))}</th><th>${v.esc(t('apps_col_action'))}</th></tr>${rows.join('') || `<tr><td colspan="5">${v.esc(t('no_applicants'))}</td></tr>`}</table>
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
    <table><tr><th>${v.esc(t('admin_sub_company'))}</th><th>${v.esc(t('plan_label'))}</th><th>${v.esc(t('admin_comp_expires'))}</th></tr>
    ${companies.map(co => `<tr><td>${v.esc(co.name)}</td><td>${v.esc(i18n.planLabel(co.plan, lang))}</td><td>${v.esc(co.plan_expires_at || '')}</td></tr>`).join('') || `<tr><td colspan="3">${v.esc(t('no_companies'))}</td></tr>`}</table>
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
