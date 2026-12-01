// Server-rendered HTML views — v3 professional theme + bilingual (ar/en).
// All UI strings come from i18n.js. Job CONTENT is never translated here.
const i18n = require('./i18n');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ---- helpers (delegated to i18n where language matters) ----

function jobTypeLabel(t, lang) { return i18n.jobTypeLabel(t, lang); }
function relDate(d, lang) { return i18n.relDate(d, lang); }

// First letter of a company name, for the avatar block.
function initial(name) {
  const s = String(name || '').trim();
  return s ? esc(s[0]) : '?';
}

// Short date (YYYY-MM-DD) for JSON-LD datePosted.
function isoDate(d) {
  const t = new Date(d);
  return isNaN(t.getTime()) ? '' : t.toISOString().slice(0, 10);
}

// Find a LinkedIn job URL inside a job description (for the prominent apply button).
function linkedInUrl(text) {
  const m = String(text || '').match(/https?:\/\/(?:www\.)?linkedin\.com\/jobs\/view\/\d+[^\s"'<>]*/i);
  return m ? m[0] : '';
}

// Normalize a company phone number to a wa.me number (UAE default).
// Returns '' when the number is missing or too short to be valid.
function waNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0') && d.length >= 9 && d.length <= 10) d = '971' + d.slice(1);
  return d.length >= 9 ? d : '';
}

function whatsappApplyUrl(phone, jobTitle, jobUrl, lang) {
  const num = waNumber(phone);
  if (!num) return '';
  const text = i18n.normLang(lang) === 'en'
    ? `Hello, I would like to apply for the job "${jobTitle}" posted on Abu Dhabi Jobs: ${jobUrl}`
    : `مرحباً، أريد التقديم على وظيفة "${jobTitle}" المنشورة على منصة وظائف أبوظبي: ${jobUrl}`;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

// JSON-LD JobPosting schema — only real data; salary omitted when unknown.
function jobJsonLd(job, companyName, baseUrl) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: [job.description, job.requirements].filter(Boolean).join('\n'),
    datePosted: isoDate(job.created_at),
    employmentType: job.job_type === 'part-time' ? 'PART_TIME' : job.job_type === 'contract' ? 'CONTRACTOR' : job.job_type === 'remote' ? 'FULL_TIME' : 'FULL_TIME',
    hiringOrganization: { '@type': 'Organization', name: companyName || 'Hiring Job in Abu Dhabi' },
    jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: job.area || 'Abu Dhabi', addressRegion: 'Abu Dhabi', addressCountry: 'AE' } },
  };
  if (job.salary) data.baseSalary = { '@type': 'MonetaryAmount', currency: 'AED', value: job.salary };
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
}

// ---- layout ----

// Brand mark (v5): the reference design's round amber mark with a single
// letter. The wordmark stays English ("ABU DHABI JOBS") on every page,
// both languages — a standing requirement from the v4 redesign.
const BRAND_MARK = `<i aria-hidden="true">A</i>`;

const USER_ICON = `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 21c.8-3.8 3.8-5.8 7.5-5.8s6.7 2 7.5 5.8"/></svg>`;

function layout({ title, user, body, extraHead = '', meta = {}, lang = 'ar', switchUrl = '' }) {
  const l = i18n.normLang(lang);
  const t = k => i18n.t(l, k);
  const desc = meta.description || t('meta_default');
  const canonical = meta.canonical || '';
  const ogType = meta.ogType || 'website';
  const pageTitle = `${title} | ${t('site_name')}`;
  const roleLabel = user ? (user.role === 'seeker' ? t('role_seeker') : user.role === 'company' ? t('role_company') : t('role_admin')) : '';
  const switchLabel = l === 'ar' ? t('lang_switch_to_en') : t('lang_switch_to_ar');
  // ONE account button in the header: a <details> dropdown with every
  // account link (logged out: all 5 sign-in/register links; logged in:
  // the right dashboard for the role + sign out). Main nav keeps only
  // Home / Jobs / About / Contact / Pricing + language toggle + this button.
  const accountMenu = user
    ? `<details class="account-menu"><summary class="account-btn">${USER_ICON}<span>${esc(user.name)}</span><span class="caret" aria-hidden="true">▾</span></summary>
       <div class="account-panel">
         <div class="account-head"><strong>${esc(user.name)}</strong><span>${esc(roleLabel)}</span></div>
         ${user.role === 'seeker' ? `<a href="/seeker/dashboard">${esc(t('nav_dashboard_seeker'))}</a>` : ''}
         ${user.role === 'company' ? `<a href="/company/dashboard">${esc(t('nav_dashboard_company'))}</a>` : ''}
         ${user.role === 'admin' ? `<a href="/admin">${esc(t('nav_admin'))}</a>` : ''}
         <a class="account-logout" href="/logout">${esc(t('nav_logout'))}</a>
       </div></details>`
    : `<details class="account-menu"><summary class="account-btn">${USER_ICON}<span>${esc(t('account_btn'))}</span><span class="caret" aria-hidden="true">▾</span></summary>
       <div class="account-panel">
         <div class="account-group">${esc(t('account_group_seekers'))}</div>
         <a href="/login">${esc(t('nav_login_seeker'))}</a>
         <a href="/register">${esc(t('nav_register_seeker'))}</a>
         <div class="account-group">${esc(t('account_group_companies'))}</div>
         <a href="/company/login">${esc(t('nav_login_company'))}</a>
         <a href="/company/register">${esc(t('nav_register_company'))}</a>
         <div class="account-group">${esc(t('account_group_admin'))}</div>
         <a href="/admin/login">${esc(t('nav_login_admin'))}</a>
       </div></details>`;
  const nav = `<a href="/">${t('nav_home')}</a>
       <a href="/jobs">${t('nav_jobs')}</a>
       <a href="/about">${t('nav_about')}</a>
       <a href="/contact">${t('nav_contact')}</a>
       <a href="/pricing">${t('nav_pricing')}</a>
       ${switchUrl ? `<a class="lang-switch" href="${esc(switchUrl)}">${esc(switchLabel)}</a>` : ''}
       ${accountMenu}`;
  const hreflang = canonical ? `
<link rel="alternate" hreflang="ar" href="${esc(canonical)}?lang=ar">
<link rel="alternate" hreflang="en" href="${esc(canonical)}?lang=en">
<link rel="alternate" hreflang="x-default" href="${esc(canonical)}?lang=ar">
<meta property="og:locale" content="${l === 'ar' ? 'ar_AE' : 'en_US'}">
<meta property="og:locale:alternate" content="${l === 'ar' ? 'en_US' : 'ar_AE'}">` : '';
  return `<!DOCTYPE html><html lang="${l}" dir="${i18n.dir(l)}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(pageTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:site_name" content="${esc(t('site_name'))}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}"><link rel="canonical" href="${esc(canonical)}">` : ''}${hreflang}
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#0E1A2B">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800;900&family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.v5.css">${extraHead}</head>
<body><header class="top"><div class="wrap">
<a class="brand" href="/" lang="en" dir="ltr">${BRAND_MARK}<span>ABU DHABI JOBS</span></a>
<nav class="nav">${nav}</nav></div></header>
<main class="wrap">${body}</main>
<footer class="bottom"><div class="wrap foot">
<div class="foot-col"><strong>${esc(t('site_name'))}</strong><p>${esc(t('footer_about'))}</p></div>
<div class="foot-col"><strong>${esc(t('footer_links'))}</strong><p><a href="/jobs">${esc(t('nav_jobs'))}</a><br><a href="/pricing">${esc(t('nav_pricing'))}</a><br><a href="/about">${esc(t('nav_about'))}</a><br><a href="/contact">${esc(t('nav_contact'))}</a><br><a href="/privacy">${esc(t('nav_privacy'))}</a><br><a href="/terms">${esc(t('nav_terms'))}</a><br><a href="/company/register">${esc(t('nav_register_company'))}</a><br><a href="/register">${esc(t('nav_register_seeker'))}</a></p></div>
<div class="foot-col"><strong>${esc(t('footer_note_title'))}</strong><p>${esc(t('footer_note'))}</p></div>
</div><div class="wrap foot-base">© 2026 ${esc(t('site_name'))} — ${esc(t('footer_rights'))}</div></footer>
</body></html>`;
}

function adHtml(ad) {
  if (!ad) return '';
  const inner = `<strong>${esc(ad.title)}</strong><p>${esc(ad.content)}</p>`;
  return ad.link ? `<div class="ad"><a href="${esc(ad.link)}" target="_blank" rel="noopener">${inner}</a></div>` : `<div class="ad">${inner}</div>`;
}

function jobCard(j, companyName, lang = 'ar') {
  const l = i18n.normLang(lang);
  const t = k => i18n.t(l, k);
  const field = j.field ? i18n.fieldLabel(j.field, l) : '';
  const area = j.area ? i18n.areaLabel(j.area, l) : '';
  const meta = [companyName || '', field].filter(Boolean).join(' • ');
  const thumb = j.image_url
    ? `<img class="job-thumb" src="${esc(j.image_url)}" alt="" loading="lazy">` : '';
  return `<article class="job${j.featured ? ' featured' : ''}">${thumb}<div>
    <div class="date">${esc(relDate(j.created_at, l))}${j.featured ? ` <span class="badge-featured">${esc(t('featured_badge'))}</span>` : ''}</div>
    <h3><a href="/jobs/${j.id}">${esc(j.title)}</a></h3>
    ${meta ? `<div class="co">${esc(meta)}</div>` : ''}
    <div class="meta">${area ? `<span>${esc(area)}</span>` : ''}${j.salary ? `<span>${esc(j.salary)}</span>` : ''}<span>${esc(jobTypeLabel(j.job_type, l))}</span></div>
  </div><a class="btn" href="/jobs/${j.id}">${esc(t('details_btn'))}</a></article>`;
}

function input(label, name, value = '', type = 'text', req = false) {
  return `<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" ${req ? 'required' : ''}></label>`;
}

function textarea(label, name, value = '') {
  return `<label>${label}<textarea name="${name}" rows="4">${esc(value)}</textarea></label>`;
}

// options: array of strings (value === label) or [value, label] pairs.
function select(label, name, options, selected = '') {
  const opts = options.map(o => {
    const val = Array.isArray(o) ? o[0] : o;
    const lab = Array.isArray(o) ? o[1] : o;
    return `<option value="${esc(val)}" ${String(val) === String(selected) ? 'selected' : ''}>${esc(lab)}</option>`;
  }).join('');
  return `<label>${label}<select name="${name}">${opts}</select></label>`;
}

// Bare <select> without a wrapping label (for the reference-style toolbar).
function bareSelect(name, options, selected = '', ariaLabel = '') {
  const opts = options.map(o => {
    const val = Array.isArray(o) ? o[0] : o;
    const lab = Array.isArray(o) ? o[1] : o;
    return `<option value="${esc(val)}" ${String(val) === String(selected) ? 'selected' : ''}>${esc(lab)}</option>`;
  }).join('');
  return `<select name="${esc(name)}" aria-label="${esc(ariaLabel)}">${opts}</select>`;
}

// Stored Arabic field/area values (kept for compatibility; labels come from i18n).
const FIELDS = ['', ...i18n.FIELDS.map(f => f.value)];
const AREAS = ['', ...i18n.AREAS.map(a => a.value)];
const JOB_TYPES = i18n.JOB_TYPES.map(j => j.value);

module.exports = {
  esc, layout, adHtml, jobCard, input, textarea, select, bareSelect,
  FIELDS, AREAS, JOB_TYPES,
  relDate, isoDate, linkedInUrl, waNumber, whatsappApplyUrl, jobJsonLd, jobTypeLabel,
  fieldOptions: i18n.fieldOptions, areaOptions: i18n.areaOptions,
  jobTypeOptions: i18n.jobTypeOptions, sortOptions: i18n.sortOptions,
  appStatusOptions: i18n.appStatusOptions,
  fieldLabel: i18n.fieldLabel, areaLabel: i18n.areaLabel,
  appStatusLabel: i18n.appStatusLabel, jobStatusLabel: i18n.jobStatusLabel,
  planLabel: i18n.planLabel,
};
