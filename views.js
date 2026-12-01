// Server-rendered HTML views (Arabic RTL, navy/gold).
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function layout({ title, user, body, extraHead = '' }) {
  const nav = user
    ? `<a href="/">الرئيسية</a>
       <a href="/jobs">الوظائف</a>
       ${user.role === 'seeker' ? '<a href="/seeker/dashboard">لوحتي</a><a href="/seeker/cvs">سيرتي الذاتية</a>' : ''}
       ${user.role === 'company' ? '<a href="/company/dashboard">لوحة الشركة</a><a href="/company/jobs/new">انشر وظيفة</a>' : ''}
       ${user.role === 'admin' ? '<a href="/admin">لوحة التحكم</a>' : ''}
       <a href="/pricing">الاشتراكات</a>
       <span class="who">${esc(user.name)} (${user.role === 'seeker' ? 'باحث' : user.role === 'company' ? 'شركة' : 'مدير'})</span>
       <a href="/logout">تسجيل الخروج</a>`
    : `<a href="/">الرئيسية</a><a href="/jobs">الوظائف</a><a href="/pricing">الاشتراكات</a>
       <a href="/login">دخول الباحثين</a><a href="/company/login">دخول الشركات</a>
       <a href="/register">تسجيل باحث</a><a href="/company/register">تسجيل شركة</a>
       <a href="/admin/login">دخول المدير</a>`;
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | وظائف أبوظبي</title>
<link rel="stylesheet" href="/style.css">${extraHead}</head>
<body><header><div class="wrap head">
<div class="logo">💼 وظائف أبوظبي <small>صفحة Hiring Job in Abu Dhabi</small></div>
<nav>${nav}</nav></div></header>
<main class="wrap">${body}</main>
<footer><div class="wrap">منصة توظيف في أبوظبي — أصحاب العمل ينشرون الوظائف والباحثون يتقدمون ويرفعون سيرتهم الذاتية. الدفع الإلكتروني الحقيقي غير متصل بعد؛ الاشتراكات تتم عبر طلب ترقية وموافقة المدير.</div></footer>
</body></html>`;
}

function adHtml(ad) {
  if (!ad) return '';
  const inner = `<strong>${esc(ad.title)}</strong><p>${esc(ad.content)}</p>`;
  return ad.link ? `<div class="ad"><a href="${esc(ad.link)}" target="_blank" rel="noopener">${inner}</a></div>` : `<div class="ad">${inner}</div>`;
}

function jobCard(j, companyName) {
  return `<article class="card">
  <h3><a href="/jobs/${j.id}">${esc(j.title)}</a></h3>
  <p class="meta">${esc(companyName || '')} • ${esc(j.field)} • ${esc(j.area)} • ${esc(j.job_type)}${j.salary ? ' • ' + esc(j.salary) : ''}${j.featured ? ' • ⭐ مميزة' : ''}</p>
  <p>${esc((j.description || '').slice(0, 200))}</p>
  <p><a class="btn" href="/jobs/${j.id}">التفاصيل والتقديم</a></p>
  </article>`;
}

function input(label, name, value = '', type = 'text', req = false) {
  return `<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" ${req ? 'required' : ''}></label>`;
}

function textarea(label, name, value = '') {
  return `<label>${label}<textarea name="${name}" rows="4">${esc(value)}</textarea></label>`;
}

function select(label, name, options, selected = '') {
  const opts = options.map(o => `<option value="${esc(o)}" ${o === selected ? 'selected' : ''}>${esc(o)}</option>`).join('');
  return `<label>${label}<select name="${name}">${opts}</select></label>`;
}

const FIELDS = ['', 'مطاعم وضيافة', 'بناء وإنشاءات', 'صحة', 'تعليم', 'تكنولوجيا', 'مبيعات', 'سائقين', 'أمن', 'تنظيف', 'إدارة', 'أخرى'];
const AREAS = ['', 'أبوظبي المدينة', 'مدينة زايد', 'العين', 'الظفرة', 'مصفح', 'بني ياس', 'جزيرة ياس', 'أخرى'];
const JOB_TYPES = ['full-time', 'part-time', 'contract', 'remote'];

module.exports = { esc, layout, adHtml, jobCard, input, textarea, select, FIELDS, AREAS, JOB_TYPES };
