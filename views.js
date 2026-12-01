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

const LOGO_SVG = `<svg class="logo-mark" viewBox="0 0 48 48" width="40" height="40" aria-hidden="true"><rect x="2" y="2" width="44" height="44" rx="10" fill="#c9a227"/><path d="M14 20h20v13a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2V20z" fill="#0a2540"/><path d="M19 20v-3a5 5 0 0 1 10 0v3" fill="none" stroke="#0a2540" stroke-width="2.6"/><path d="M14 26h20" stroke="#c9a227" stroke-width="2.4"/><rect x="22" y="27.5" width="4" height="4" rx="1" fill="#c9a227"/></svg>`;

function layout({ title, user, body, extraHead = '', meta = {}, lang = 'ar', switchUrl = '' }) {
  const l = i18n.normLang(lang);
  const t = k => i18n.t(l, k);
  const desc = meta.description || t('meta_default');
  const canonical = meta.canonical || '';
  const ogType = meta.ogType || 'website';
  const pageTitle = `${title} | ${t('site_name')}`;
  const roleLabel = user ? (user.role === 'seeker' ? t('role_seeker') : user.role === 'company' ? t('role_company') : t('role_admin')) : '';
  const otherLang = l === 'ar' ? 'en' : 'ar';
  const switchLabel = l === 'ar' ? t('lang_switch_to_en') : t('lang_switch_to_ar');
  const nav = user
    ? `<a href="/">${t('nav_home')}</a>
       <a href="/jobs">${t('nav_jobs')}</a>
       ${user.role === 'seeker' ? `<a href="/seeker/dashboard">${t('nav_dashboard_seeker')}</a><a href="/seeker/cvs">${t('nav_cvs')}</a>` : ''}
       ${user.role === 'company' ? `<a href="/company/dashboard">${t('nav_dashboard_company')}</a><a href="/company/jobs/new">${t('nav_post_job')}</a>` : ''}
       ${user.role === 'admin' ? `<a href="/admin">${t('nav_admin')}</a>` : ''}
       <a href="/pricing">${t('nav_pricing')}</a>
       <span class="who">${esc(user.name)} (${roleLabel})</span>
       <a href="/logout">${t('nav_logout')}</a>
       ${switchUrl ? `<a class="lang-switch" href="${esc(switchUrl)}">${esc(switchLabel)}</a>` : ''}`
    : `<a href="/">${t('nav_home')}</a><a href="/jobs">${t('nav_jobs')}</a><a href="/pricing">${t('nav_pricing')}</a>
       <a href="/login">${t('nav_login_seeker')}</a><a href="/company/login">${t('nav_login_company')}</a>
       <a href="/register">${t('nav_register_seeker')}</a><a href="/company/register">${t('nav_register_company')}</a>
       <a href="/admin/login">${t('nav_login_admin')}</a>
       ${switchUrl ? `<a class="lang-switch" href="${esc(switchUrl)}">${esc(switchLabel)}</a>` : ''}`;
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
<link rel="stylesheet" href="/style.css">${extraHead}</head>
<body><header><div class="wrap head">
<a class="brand" href="/">${LOGO_SVG}<span class="brand-text">${esc(t('site_name'))}<small>${esc(t('site_tagline'))}</small></span></a>
<nav>${nav}</nav></div></header>
<main class="wrap">${body}</main>
<footer><div class="wrap foot">
<div class="foot-col"><strong>${esc(t('site_name'))}</strong><p>${esc(t('footer_about'))}</p></div>
<div class="foot-col"><strong>${esc(t('footer_links'))}</strong><p><a href="/jobs">${esc(t('nav_jobs'))}</a><br><a href="/pricing">${esc(t('nav_pricing'))}</a><br><a href="/company/register">${esc(t('nav_register_company'))}</a><br><a href="/register">${esc(t('nav_register_seeker'))}</a></p></div>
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
  const snippet = esc((j.description || '').replace(/https?:\/\/\S+/g, '').trim().slice(0, 180));
  const field = j.field ? i18n.fieldLabel(j.field, l) : '';
  const area = j.area ? i18n.areaLabel(j.area, l) : '';
  return `<article class="card job-card${j.featured ? ' featured' : ''}">
  <div class="job-top">
    <div class="avatar" aria-hidden="true">${initial(companyName)}</div>
    <div class="job-head">
      <h3><a href="/jobs/${j.id}">${esc(j.title)}</a></h3>
      <p class="meta">${esc(companyName || '')}${field ? ' • ' + esc(field) : ''}${area ? ' • ' + esc(area) : ''} • ${esc(jobTypeLabel(j.job_type, l))}${j.salary ? ' • ' + esc(j.salary) : ''}</p>
    </div>
    ${j.featured ? `<span class="badge-featured">${esc(t('featured_badge'))}</span>` : ''}
  </div>
  ${snippet ? `<p class="job-snippet">${snippet}</p>` : ''}
  <div class="job-foot">
    <span class="job-date">${esc(relDate(j.created_at, l))}</span>
    <a class="btn btn-small" href="/jobs/${j.id}">${esc(t('details_btn'))}</a>
  </div>
  </article>`;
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

// Stored Arabic field/area values (kept for compatibility; labels come from i18n).
const FIELDS = ['', ...i18n.FIELDS.map(f => f.value)];
const AREAS = ['', ...i18n.AREAS.map(a => a.value)];
const JOB_TYPES = i18n.JOB_TYPES.map(j => j.value);

module.exports = {
  esc, layout, adHtml, jobCard, input, textarea, select,
  FIELDS, AREAS, JOB_TYPES,
  relDate, isoDate, linkedInUrl, waNumber, whatsappApplyUrl, jobJsonLd, jobTypeLabel,
  fieldOptions: i18n.fieldOptions, areaOptions: i18n.areaOptions,
  jobTypeOptions: i18n.jobTypeOptions, sortOptions: i18n.sortOptions,
  appStatusOptions: i18n.appStatusOptions,
  fieldLabel: i18n.fieldLabel, areaLabel: i18n.areaLabel,
  appStatusLabel: i18n.appStatusLabel, jobStatusLabel: i18n.jobStatusLabel,
  planLabel: i18n.planLabel,
};
