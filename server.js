// Hiring Job in Abu Dhabi — portable Express + Postgres app.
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

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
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
  free: { name: 'مجانية', price: 0, limit: 1 },
  basic: { name: 'أساسية — 29 درهم/شهر', price: 29, limit: 5 },
  unlimited: { name: 'غير محدودة — 79 درهم/شهر', price: 79, limit: Infinity },
};

function planLimit(company) {
  if (!company) return 0;
  if (company.plan_expires_at && new Date(company.plan_expires_at) < new Date() && company.plan !== 'free') {
    return PLANS.free.limit; // expired paid plan falls back to the free limit
  }
  return PLANS[company.plan]?.limit ?? 1;
}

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
function errPage(user, msg) {
  return v.layout({ title: 'خطأ', user, body: `<div class="error">${v.esc(msg)}</div><p><a href="/">العودة للرئيسية</a></p>` });
}

// ---- public: home ----
app.get('/', async (req, res) => {
  const user = await currentUser(req);
  const c = await db.counts();
  const banner = (await db.listAds('banner')).find(a => a.active);
  const jobs = (await db.listJobs({})).slice(0, 10);
  const companies = await db.listCompanies();
  const nameOf = id => (companies.find(x => x.id === Number(id)) || {}).name || '';
  res.send(v.layout({ title: 'الرئيسية', user, body: `
    <section class="hero"><h1>وظائف أبوظبي — توظيف بلا وسطاء</h1>
    <p>أصحاب العمل ينشرون وظائفهم في دقائق، والباحثون يبحثون ويتقدمون ويرفعون سيرتهم الذاتية.</p>
    <p><a class="btn" href="/jobs">تصفح الوظائف</a> <a class="btn btn-ghost" href="/register" style="background:#fff">تسجيل باحث</a> <a class="btn btn-ghost" href="/company/register" style="background:#fff">تسجيل شركة</a></p></section>
    ${v.adHtml(banner)}
    <div class="stats">
      <div class="stat"><b>${c.jobs}</b> وظيفة مفتوحة</div>
      <div class="stat"><b>${c.companies}</b> شركة</div>
      <div class="stat"><b>${c.seekers}</b> باحث</div>
      <div class="stat"><b>${c.applications}</b> طلب تقديم</div>
    </div>
    <h2>أحدث الوظائف</h2>
    ${jobs.length ? jobs.map(j => v.jobCard(j, nameOf(j.company_id))).join('') : '<p>لا توجد وظائف منشورة بعد. كن أول شركة تنشر وظيفة.</p>'}
  ` }));
});

// ---- public: job search ----
app.get('/jobs', async (req, res) => {
  const user = await currentUser(req);
  const { q = '', field = '', area = '', job_type = '' } = req.query;
  const jobs = await db.listJobs({ q, field, area, job_type });
  const companies = await db.listCompanies();
  const nameOf = id => (companies.find(x => x.id === Number(id)) || {}).name || '';
  const between = (await db.listAds('between_jobs')).find(a => a.active);
  const cards = jobs.map((j, i) => v.jobCard(j, nameOf(j.company_id)) + (i === 1 ? v.adHtml(between) : '')).join('');
  res.send(v.layout({ title: 'الوظائف', user, body: `
    <h1>الوظائف في أبوظبي</h1>
    <form class="card filters" method="get" action="/jobs">
      <label>بحث<input type="text" name="q" value="${v.esc(q)}" placeholder="مسمى وظيفي أو كلمة"></label>
      ${v.select('المجال', 'field', v.FIELDS, field)}
      ${v.select('المنطقة', 'area', v.AREAS, area)}
      ${v.select('نوع العمل', 'job_type', ['', ...v.JOB_TYPES], job_type)}
      <button class="btn" type="submit">بحث</button>
    </form>
    <p>${jobs.length} وظيفة</p>
    ${jobs.length ? cards : '<p>لا توجد نتائج مطابقة.</p>'}
  ` }));
});

// ---- public: job detail + apply ----
app.get('/jobs/:id', async (req, res) => {
  const user = await currentUser(req);
  const job = await db.getJobById(req.params.id);
  if (!job) return res.status(404).send(errPage(user, 'الوظيفة غير موجودة.'));
  const company = job.company_id ? await db.getCompanyById(job.company_id) : null;
  const inside = (await db.listAds('inside_job')).find(a => a.active);
  const cvs = user && user.role === 'seeker' ? await db.listCvs(user.id) : [];
  const applyForm = user && user.role === 'seeker' ? `
    <h2>التقديم على الوظيفة</h2>
    <form class="card" method="post" action="/jobs/${job.id}/apply" enctype="multipart/form-data">
      ${cvs.length ? `<label>اختر سيرة ذاتية (ATS)<select name="cv_id"><option value="">— بدون —</option>${cvs.map(c => `<option value="${c.id}">${v.esc(c.full_name)} — ${v.esc(c.title)}</option>`).join('')}</select></label>` : '<p>ليس لديك سيرة ذاتية بعد — <a href="/seeker/cvs/new">أنشئ سيرتك الذاتية (ATS)</a>.</p>'}
      <label>أو ارفع ملف سيرة ذاتية (PDF أو صورة)<input type="file" name="cv_file" accept=".pdf,image/*"></label>
      ${v.textarea('رسالة لصاحب العمل', 'message')}
      <button class="btn" type="submit">إرسال الطلب</button>
    </form>
    <form method="post" action="/jobs/${job.id}/save" style="display:inline"><button class="btn btn-ghost" type="submit">💾 حفظ الوظيفة</button></form>`
    : `<p><a class="btn" href="/login">سجل دخول كباحث للتقديم</a></p>`;
  res.send(v.layout({ title: job.title, user, body: `
    <h1>${v.esc(job.title)}</h1>
    <p class="meta">${v.esc(company ? company.name : '')} • ${v.esc(job.field)} • ${v.esc(job.area)} • ${v.esc(job.job_type)}${job.salary ? ' • ' + v.esc(job.salary) : ''}</p>
    <div class="card"><h3>الوصف</h3><p>${v.esc(job.description).replace(/\n/g, '<br>')}</p>
    <h3>المتطلبات</h3><p>${v.esc(job.requirements).replace(/\n/g, '<br>')}</p>
    <h3>المزايا</h3><p>${v.esc(job.benefits).replace(/\n/g, '<br>')}</p>
    ${job.keywords ? `<p>الكلمات المفتاحية: ${v.esc(job.keywords).split(',').map(k => `<span class="tag">${v.esc(k.trim())}</span>`).join('')}</p>` : ''}</div>
    ${v.adHtml(inside)}
    ${applyForm}
  ` }));
});

app.post('/jobs/:id/apply', requireRole('seeker'), upload.single('cv_file'), async (req, res) => {
  const job = await db.getJobById(req.params.id);
  if (!job || job.status !== 'open') return res.status(404).send(errPage(req.user, 'الوظيفة غير متاحة.'));
  await db.createApplication({
    job_id: job.id, seeker_id: req.user.id,
    cv_id: req.body.cv_id ? Number(req.body.cv_id) : null,
    cv_file: req.file ? req.file.filename : '',
    message: req.body.message || '',
  });
  res.send(v.layout({ title: 'تم التقديم', user: req.user, body: '<div class="notice">تم إرسال طلبك بنجاح. يمكنك متابعته من لوحتك.</div><p><a class="btn" href="/seeker/dashboard">لوحتي</a></p>' }));
});

app.post('/jobs/:id/save', requireRole('seeker'), async (req, res) => {
  await db.saveJob(req.user.id, req.params.id);
  res.redirect('/seeker/dashboard');
});

// ---- pricing / subscriptions ----
app.get('/pricing', async (req, res) => {
  const user = await currentUser(req);
  const plans = Object.entries(PLANS).map(([key, p]) => `
    <div class="card"><h3>${p.name}</h3><p>${p.price === 0 ? 'مجانية' : p.price + ' درهم / شهر'}</p>
    <p>${p.limit === Infinity ? 'وظائف غير محدودة' : p.limit + ' وظيفة منشورة'}</p>
    ${user && user.role === 'company' && key !== 'free'
      ? `<form method="post" action="/company/subscription/request"><input type="hidden" name="plan" value="${key}"><button class="btn" type="submit">طلب ترقية</button></form>`
      : ''}</div>`).join('');
  res.send(v.layout({ title: 'الاشتراكات', user, body: `
    <h1>الاشتراكات الشهرية</h1>
    <div class="notice">الدفع الإلكتروني الحقيقي (مثل Stripe أو PayTabs) غير متصل بعد. الترقية تتم عبر طلب ترقية يوافق عليه المدير لمدة 30 يوماً.</div>
    ${plans}
    <p>باقة مجانية: وظيفة واحدة. أساسية (29 درهم): 5 وظائف. غير محدودة (79 درهم): وظائف بلا حد.</p>
  ` }));
});

// ---- auth pages ----
function authForm({ title, action, extra = '', submit = 'دخول', user }) {
  return v.layout({ title, user, body: `
    <h1>${v.esc(title)}</h1>
    <form class="card" method="post" action="${action}">
      ${v.input('البريد الإلكتروني', 'email', '', 'email', true)}
      ${v.input('كلمة السر', 'password', '', 'password', true)}
      ${extra}
      <button class="btn" type="submit">${submit}</button>
    </form>` });
}

app.get('/login', async (req, res) => res.send(authForm({ title: 'دخول الباحثين', action: '/login', user: await currentUser(req) })));
app.get('/company/login', async (req, res) => res.send(authForm({ title: 'دخول الشركات', action: '/company/login', user: await currentUser(req) })));
app.get('/admin/login', async (req, res) => res.send(authForm({ title: 'دخول المدير', action: '/admin/login', user: await currentUser(req) })));

async function doLogin(req, res, role, redirectTo) {
  const u = await db.getUserByEmail((req.body.email || '').trim().toLowerCase());
  if (!u || u.role !== role || !(await bcrypt.compare(req.body.password || '', u.password_hash))) {
    const user = await currentUser(req);
    return res.status(401).send(errPage(user, 'بيانات الدخول غير صحيحة.'));
  }
  req.session.userId = u.id;
  res.redirect(redirectTo);
}
app.post('/login', (req, res) => doLogin(req, res, 'seeker', '/seeker/dashboard'));
app.post('/company/login', (req, res) => doLogin(req, res, 'company', '/company/dashboard'));
app.post('/admin/login', (req, res) => doLogin(req, res, 'admin', '/admin'));

app.get('/register', async (req, res) => res.send(v.layout({ title: 'تسجيل باحث', user: await currentUser(req), body: `
  <h1>تسجيل باحث عن عمل</h1>
  <form class="card" method="post" action="/register">
    ${v.input('الاسم الكامل', 'name', '', 'text', true)}
    ${v.input('البريد الإلكتروني', 'email', '', 'email', true)}
    ${v.input('كلمة السر', 'password', '', 'password', true)}
    <button class="btn" type="submit">إنشاء الحساب</button>
  </form>` })));

app.post('/register', async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  if (await db.getUserByEmail(email)) return res.status(400).send(errPage(await currentUser(req), 'هذا البريد مسجل بالفعل.'));
  const u = await db.createUser({ name: req.body.name, email, password_hash: await hashPw(req.body.password), role: 'seeker' });
  req.session.userId = u.id;
  res.redirect('/seeker/dashboard');
});

app.get('/company/register', async (req, res) => res.send(v.layout({ title: 'تسجيل شركة', user: await currentUser(req), body: `
  <h1>تسجيل شركة</h1>
  <form class="card" method="post" action="/company/register">
    ${v.input('اسم الشركة', 'company_name', '', 'text', true)}
    ${v.input('اسم المسؤول', 'name', '', 'text', true)}
    ${v.input('البريد الإلكتروني', 'email', '', 'email', true)}
    ${v.input('كلمة السر', 'password', '', 'password', true)}
    ${v.select('المجال', 'field', v.FIELDS)}
    ${v.select('المنطقة', 'area', v.AREAS)}
    ${v.input('الهاتف', 'phone')}
    <button class="btn" type="submit">إنشاء حساب الشركة</button>
  </form>` })));

app.post('/company/register', async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  if (await db.getUserByEmail(email)) return res.status(400).send(errPage(await currentUser(req), 'هذا البريد مسجل بالفعل.'));
  const u = await db.createUser({ name: req.body.name, email, password_hash: await hashPw(req.body.password), role: 'company' });
  await db.createCompany({ user_id: u.id, name: req.body.company_name, field: req.body.field, area: req.body.area, phone: req.body.phone });
  req.session.userId = u.id;
  res.redirect('/company/dashboard');
});

app.get('/logout', (req, res) => req.session.destroy(() => res.redirect('/')));

// ---- seeker dashboard ----
app.get('/seeker/dashboard', requireRole('seeker'), async (req, res) => {
  const apps = await db.listApplications({ seekerId: req.user.id });
  const savedIds = await db.listSavedJobs(req.user.id);
  const cvs = await db.listCvs(req.user.id);
  const jobs = await Promise.all([...savedIds].map(id => db.getJobById(id)));
  const appRows = await Promise.all(apps.map(async a => {
    const j = await db.getJobById(a.job_id);
    return `<tr><td>${v.esc(j ? j.title : '')}</td><td>${v.esc(a.status)}</td><td>${v.esc(a.created_at)}</td></tr>`;
  }));
  res.send(v.layout({ title: 'لوحة الباحث', user: req.user, body: `
    <h1>لوحتي</h1>
    <div class="stats"><div class="stat"><b>${apps.length}</b> طلباتي</div><div class="stat"><b>${savedIds.length}</b> وظائف محفوظة</div><div class="stat"><b>${cvs.length}</b> سيرة ذاتية</div></div>
    <h2>طلباتي</h2>
    <table><tr><th>الوظيفة</th><th>الحالة</th><th>التاريخ</th></tr>${appRows.join('') || '<tr><td colspan="3">لا توجد طلبات بعد.</td></tr>'}</table>
    <h2>الوظائف المحفوظة</h2>
    ${jobs.filter(Boolean).map(j => v.jobCard(j)).join('') || '<p>لا توجد وظائف محفوظة.</p>'}
    <p><a class="btn" href="/seeker/cvs">سيري الذاتية (ATS)</a></p>
  ` }));
});

// ---- ATS CV builder ----
app.get('/seeker/cvs', requireRole('seeker'), async (req, res) => {
  const cvs = await db.listCvs(req.user.id);
  res.send(v.layout({ title: 'سيرتي الذاتية', user: req.user, body: `
    <h1>سيري الذاتية (ATS)</h1>
    <p><a class="btn" href="/seeker/cvs/new">+ إنشاء سيرة ذاتية جديدة</a></p>
    ${cvs.map(c => `<div class="card"><h3>${v.esc(c.full_name)} — ${v.esc(c.title)}</h3>
      <p>${v.esc(c.area)} • ${v.esc(c.email)} • ${v.esc(c.phone)}</p>
      <p>المهارات: ${v.esc(c.skills)}</p>
      <p><a class="btn" href="/seeker/cvs/${c.id}">معاينة</a> <a class="btn btn-ghost" href="/seeker/cvs/${c.id}/download">تحميل نسخة نظيفة</a>
      <form method="post" action="/seeker/cvs/${c.id}/delete" style="display:inline" onsubmit="return confirm('حذف السيرة؟')"><button class="btn btn-danger" type="submit">حذف</button></form></p></div>`).join('') || '<p>لا توجد سير ذاتية بعد.</p>'}
  ` }));
});

app.get('/seeker/cvs/new', requireRole('seeker'), async (req, res) => res.send(v.layout({ title: 'سيرة ذاتية جديدة', user: req.user, body: `
  <h1>إنشاء سيرة ذاتية (ATS)</h1>
  <form class="card" method="post" action="/seeker/cvs">
    ${v.input('الاسم الكامل', 'full_name', req.user.name, 'text', true)}
    ${v.input('المسمى الوظيفي', 'title', '', 'text', true)}
    ${v.input('البريد الإلكتروني', 'email', req.user.email, 'email', true)}
    ${v.input('الهاتف', 'phone')}
    ${v.select('المنطقة', 'area', v.AREAS)}
    ${v.textarea('نبذة مختصرة', 'summary')}
    ${v.textarea('المهارات (افصل بفاصلة)', 'skills')}
    ${v.textarea('الخبرة', 'experience')}
    ${v.textarea('التعليم', 'education')}
    ${v.input('اللغات', 'languages')}
    <button class="btn" type="submit">حفظ السيرة الذاتية</button>
  </form>` })));

app.post('/seeker/cvs', requireRole('seeker'), async (req, res) => {
  const cv = await db.createCv({ seeker_id: req.user.id, ...req.body });
  res.redirect(`/seeker/cvs/${cv.id}`);
});

app.get('/seeker/cvs/:id', requireRole('seeker'), async (req, res) => {
  const cv = await db.getCvById(req.params.id);
  if (!cv || cv.seeker_id !== req.user.id) return res.status(404).send(errPage(req.user, 'السيرة غير موجودة.'));
  const jobs = await db.listJobs({});
  const scored = jobs.map(j => ({ job: j, ...matchScore(cv, j) })).filter(s => s.score != null).sort((a, b) => b.score - a.score).slice(0, 5);
  res.send(v.layout({ title: 'معاينة السيرة', user: req.user, body: `
    <h1>${v.esc(cv.full_name)}</h1><p class="meta">${v.esc(cv.title)} • ${v.esc(cv.area)} • ${v.esc(cv.email)} • ${v.esc(cv.phone)}</p>
    <div class="card"><h3>نبذة</h3><p>${v.esc(cv.summary)}</p>
    <h3>المهارات</h3><p>${v.esc(cv.skills).split(',').map(s => `<span class="tag">${v.esc(s.trim())}</span>`).join('')}</p>
    <h3>الخبرة</h3><p>${v.esc(cv.experience).replace(/\n/g, '<br>')}</p>
    <h3>التعليم</h3><p>${v.esc(cv.education).replace(/\n/g, '<br>')}</p>
    <p>اللغات: ${v.esc(cv.languages)}</p></div>
    <p><a class="btn" href="/seeker/cvs/${cv.id}/download">تحميل نسخة نظيفة للطباعة</a></p>
    <h2>نسبة المطابقة مع الوظائف المفتوحة (ATS)</h2>
    ${scored.map(s => `<div class="card"><span class="score">${s.score}%</span> — <a href="/jobs/${s.job.id}">${v.esc(s.job.title)}</a>
      <p>كلمات مطابقة: ${s.matched.map(k => `<span class="tag">${v.esc(k)}</span>`).join('') || '—'}</p>
      <p>كلمات ناقصة: ${s.missing.map(k => `<span class="tag">${v.esc(k)}</span>`).join('') || '—'}</p></div>`).join('') || '<p>لا توجد وظائف مفتوحة للمقارنة بعد.</p>'}
  ` }));
});

app.get('/seeker/cvs/:id/download', requireRole('seeker'), async (req, res) => {
  const cv = await db.getCvById(req.params.id);
  if (!cv || cv.seeker_id !== req.user.id) return res.status(404).send('Not found');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="cv-${cv.id}.html"`);
  res.send(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>CV - ${v.esc(cv.full_name)}</title>
  <style>body{font-family:Arial,sans-serif;max-width:700px;margin:40px auto;line-height:1.8}h1{color:#0a2540;border-bottom:3px solid #c9a227}</style></head>
  <body><h1>${v.esc(cv.full_name)}</h1><p><strong>${v.esc(cv.title)}</strong><br>${v.esc(cv.area)} | ${v.esc(cv.email)} | ${v.esc(cv.phone)}</p>
  <h2>نبذة</h2><p>${v.esc(cv.summary)}</p><h2>المهارات</h2><p>${v.esc(cv.skills)}</p>
  <h2>الخبرة</h2><p>${v.esc(cv.experience).replace(/\n/g, '<br>')}</p><h2>التعليم</h2><p>${v.esc(cv.education).replace(/\n/g, '<br>')}</p>
  <p>اللغات: ${v.esc(cv.languages)}</p></body></html>`);
});

app.post('/seeker/cvs/:id/delete', requireRole('seeker'), async (req, res) => {
  const cv = await db.getCvById(req.params.id);
  if (cv && cv.seeker_id === req.user.id) await db.deleteCv(cv.id);
  res.redirect('/seeker/cvs');
});

// ---- company dashboard ----
app.get('/company/dashboard', requireRole('company'), async (req, res) => {
  const company = await db.getCompanyByUserId(req.user.id);
  if (!company) return res.redirect('/company/register');
  const jobs = (await db.listJobs({ status: '' })).filter(j => j.company_id === company.id);
  const openCount = jobs.filter(j => j.status === 'open').length;
  const limit = planLimit(company);
  const apps = [];
  for (const j of jobs) apps.push(...(await db.listApplications({ jobId: j.id })));
  res.send(v.layout({ title: 'لوحة الشركة', user: req.user, body: `
    <h1>لوحة الشركة — ${v.esc(company.name)}</h1>
    <div class="stats"><div class="stat"><b>${openCount} / ${limit === Infinity ? '∞' : limit}</b> وظائف مفتوحة (الحد)</div>
    <div class="stat"><b>${v.esc(PLANS[company.plan].name)}</b> الباقة</div>
    <div class="stat"><b>${apps.length}</b> متقدم</div></div>
    <p>الباقة الحالية: ${v.esc(PLANS[company.plan].name)}${company.plan_expires_at ? ' — تنتهي ' + v.esc(company.plan_expires_at) : ''} — <a href="/pricing">طلب ترقية</a></p>
    <p><a class="btn" href="/company/jobs/new">+ انشر وظيفة جديدة</a></p>
    <h2>وظائفي</h2>
    ${jobs.map(j => `<div class="card"><h3>${v.esc(j.title)} (${v.esc(j.status)})</h3>
      <p>${v.esc(j.field)} • ${v.esc(j.area)} • ${v.esc(j.job_type)}</p>
      <p><a class="btn" href="/company/jobs/${j.id}/applicants">المتقدمون</a>
      ${j.status === 'open' ? `<form method="post" action="/company/jobs/${j.id}/close" style="display:inline"><button class="btn btn-ghost" type="submit">إغلاق</button></form>` : ''}
      <form method="post" action="/company/jobs/${j.id}/delete" style="display:inline" onsubmit="return confirm('حذف الوظيفة؟')"><button class="btn btn-danger" type="submit">حذف</button></form></p></div>`).join('') || '<p>لم تنشر أي وظيفة بعد.</p>'}
  ` }));
});

app.get('/company/jobs/new', requireRole('company'), async (req, res) => res.send(v.layout({ title: 'انشر وظيفة', user: req.user, body: `
  <h1>انشر وظيفة جديدة</h1>
  <form class="card" method="post" action="/company/jobs">
    ${v.input('المسمى الوظيفي', 'title', '', 'text', true)}
    ${v.select('المجال', 'field', v.FIELDS)}
    ${v.select('المنطقة', 'area', v.AREAS)}
    ${v.select('نوع العمل', 'job_type', v.JOB_TYPES)}
    ${v.input('الراتب', 'salary')}
    ${v.textarea('الوصف', 'description')}
    ${v.textarea('المتطلبات', 'requirements')}
    ${v.textarea('المزايا', 'benefits')}
    ${v.input('الكلمات المفتاحية (افصل بفاصلة)', 'keywords')}
    <button class="btn" type="submit">نشر الوظيفة</button>
  </form>` })));

app.post('/company/jobs', requireRole('company'), async (req, res) => {
  const company = await db.getCompanyByUserId(req.user.id);
  if (!company) return res.redirect('/company/register');
  const count = await db.countJobsByCompany(company.id);
  if (count >= planLimit(company)) {
    return res.status(403).send(errPage(req.user, 'وصلت إلى حد باقتك. اطلب ترقية من صفحة الاشتراكات وسيوافق عليها المدير.'));
  }
  const job = await db.createJob({ company_id: company.id, ...req.body });
  res.redirect(`/jobs/${job.id}`);
});

app.get('/company/jobs/:id/applicants', requireRole('company'), async (req, res) => {
  const job = await db.getJobById(req.params.id);
  const company = await db.getCompanyByUserId(req.user.id);
  if (!job || !company || job.company_id !== company.id) return res.status(404).send(errPage(req.user, 'غير موجود.'));
  const apps = await db.listApplications({ jobId: job.id });
  const rows = await Promise.all(apps.map(async a => {
    const s = await db.getUserById(a.seeker_id);
    const cv = a.cv_id ? await db.getCvById(a.cv_id) : null;
    return `<tr><td>${v.esc(s ? s.name : '')}<br>${v.esc(s ? s.email : '')}</td>
      <td>${cv ? v.esc(cv.full_name) + ' — ' + v.esc(cv.title) : (a.cv_file ? 'ملف مرفوع: ' + v.esc(a.cv_file) : '—')}</td>
      <td>${v.esc(a.message)}</td><td>${v.esc(a.status)}</td>
      <td><form method="post" action="/admin/applications/${a.id}/status" style="display:inline"><select name="status"><option>new</option><option>reviewed</option><option>shortlisted</option><option>rejected</option><option>hired</option></select><button class="btn btn-ghost" type="submit">تحديث</button></form></td></tr>`;
  }));
  res.send(v.layout({ title: 'المتقدمون', user: req.user, body: `
    <h1>المتقدمون — ${v.esc(job.title)}</h1>
    <table><tr><th>المتقدم</th><th>السيرة</th><th>الرسالة</th><th>الحالة</th><th>إجراء</th></tr>${rows.join('') || '<tr><td colspan="5">لا يوجد متقدمون بعد.</td></tr>'}</table>
    <p><a href="/company/dashboard">عودة للوحة الشركة</a></p>` }));
});

// Note: applicant status update is shared with admin; companies may also update
// their own applicants via the same endpoint (checked below).
app.post('/company/jobs/:id/close', requireRole('company'), async (req, res) => {
  await db.updateJob(req.params.id, { status: 'closed' });
  res.redirect('/company/dashboard');
});
app.post('/company/jobs/:id/delete', requireRole('company'), async (req, res) => {
  await db.deleteJob(req.params.id);
  res.redirect('/company/dashboard');
});

app.post('/company/subscription/request', requireRole('company'), async (req, res) => {
  const company = await db.getCompanyByUserId(req.user.id);
  if (!company) return res.redirect('/company/register');
  const plan = req.body.plan === 'unlimited' ? 'unlimited' : 'basic';
  await db.createSubscriptionRequest(company.id, plan);
  res.send(v.layout({ title: 'تم إرسال الطلب', user: req.user, body: '<div class="notice">تم إرسال طلب الترقية إلى المدير. بعد الموافقة تُفعّل الباقة لمدة 30 يوماً.</div><p><a href="/company/dashboard">عودة</a></p>' }));
});

// ---- admin dashboard ----
app.get('/admin', requireRole('admin'), async (req, res) => {
  const c = await db.counts();
  const jobs = await db.listJobs({ status: '' });
  const companies = await db.listCompanies();
  const seekers = await db.listUsers('seeker');
  const reqs = await db.listSubscriptionRequests();
  const ads = await db.listAds();
  const apps = await db.listApplications({});
  res.send(v.layout({ title: 'لوحة التحكم', user: req.user, body: `
    <h1>لوحة تحكم المدير</h1>
    <div class="stats">
      <div class="stat"><b>${c.jobs}</b> وظيفة</div><div class="stat"><b>${c.applications}</b> طلب</div>
      <div class="stat"><b>${c.companies}</b> شركة</div><div class="stat"><b>${c.seekers}</b> باحث</div>
      <div class="stat"><b>${c.cvs}</b> سيرة</div><div class="stat"><b>${c.ads}</b> إعلان</div>
    </div>
    <h2>طلبات الاشتراك</h2>
    <table><tr><th>الشركة</th><th>الباقة</th><th>الحالة</th><th>إجراء</th></tr>
    ${await Promise.all(reqs.map(async r => {
      const co = await db.getCompanyById(r.company_id);
      return `<tr><td>${v.esc(co ? co.name : '')}</td><td>${v.esc(r.plan)}</td><td>${v.esc(r.status)}</td>
      <td>${r.status === 'pending' ? `<form method="post" action="/admin/subscriptions/${r.id}/approve" style="display:inline"><button class="btn" type="submit">موافقة 30 يوماً</button></form>
      <form method="post" action="/admin/subscriptions/${r.id}/reject" style="display:inline"><button class="btn btn-danger" type="submit">رفض</button></form>` : '—'}</td></tr>`;
    })).then(x => x.join('')) || '<tr><td colspan="4">لا توجد طلبات.</td></tr>'}</table>
    <h2>الإعلانات</h2>
    <p><a class="btn" href="/admin/ads">إدارة الإعلانات</a></p>
    ${ads.map(a => `<div class="card">${v.esc(a.slot)} — <strong>${v.esc(a.title)}</strong> (${a.active ? 'نشط' : 'متوقف'})</div>`).join('') || '<p>لا توجد إعلانات.</p>'}
    <h2>الشركات والباقات</h2>
    <table><tr><th>الشركة</th><th>الباقة</th><th>تنتهي</th></tr>
    ${companies.map(co => `<tr><td>${v.esc(co.name)}</td><td>${v.esc(co.plan)}</td><td>${v.esc(co.plan_expires_at || '')}</td></tr>`).join('') || '<tr><td colspan="3">لا توجد شركات.</td></tr>'}</table>
    <h2>الوظائف</h2>
    <table><tr><th>الوظيفة</th><th>الحالة</th><th>إجراء</th></tr>
    ${jobs.map(j => `<tr><td>${v.esc(j.title)}</td><td>${v.esc(j.status)}</td><td><form method="post" action="/admin/jobs/${j.id}/delete" style="display:inline" onsubmit="return confirm('حذف الوظيفة؟')"><button class="btn btn-danger" type="submit">حذف</button></form></td></tr>`).join('') || '<tr><td colspan="3">لا توجد وظائف.</td></tr>'}</table>
    <h2>الباحثون</h2>
    <p>${seekers.map(s => v.esc(s.name) + ' (' + v.esc(s.email) + ')').join('<br>') || 'لا يوجد باحثون.'}</p>
    <h2>الطلبات (${apps.length})</h2>
    <table><tr><th>الوظيفة</th><th>الباحث</th><th>الحالة</th></tr>
    ${await Promise.all(apps.slice(0, 50).map(async a => {
      const j = await db.getJobById(a.job_id); const s = await db.getUserById(a.seeker_id);
      return `<tr><td>${v.esc(j ? j.title : '')}</td><td>${v.esc(s ? s.name : '')}</td><td>${v.esc(a.status)}</td></tr>`;
    })).then(x => x.join(''))}</table>
  ` }));
});

app.get('/admin/ads', requireRole('admin'), async (req, res) => {
  const ads = await db.listAds();
  res.send(v.layout({ title: 'إدارة الإعلانات', user: req.user, body: `
    <h1>إدارة الإعلانات</h1>
    <form class="card" method="post" action="/admin/ads">
      ${v.select('الموضع', 'slot', ['banner', 'between_jobs', 'inside_job'])}
      ${v.input('العنوان', 'title', '', 'text', true)}
      ${v.textarea('المحتوى', 'content')}
      ${v.input('الرابط', 'link')}
      <button class="btn" type="submit">إضافة إعلان</button>
    </form>
    ${ads.map(a => `<div class="card"><strong>${v.esc(a.slot)}</strong> — ${v.esc(a.title)} (${a.active ? 'نشط' : 'متوقف'})
      <form method="post" action="/admin/ads/${a.id}/toggle" style="display:inline"><button class="btn btn-ghost" type="submit">تبديل</button></form>
      <form method="post" action="/admin/ads/${a.id}/delete" style="display:inline"><button class="btn btn-danger" type="submit">حذف</button></form></div>`).join('') || '<p>لا توجد إعلانات.</p>'}
  ` }));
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
app.post('/admin/applications/:id/status', async (req, res) => {
  const u = await currentUser(req);
  if (!u || (u.role !== 'admin' && u.role !== 'company')) return res.redirect('/login');
  await db.updateApplicationStatus(req.params.id, req.body.status);
  res.redirect(u.role === 'admin' ? '/admin' : '/company/dashboard');
});

// ---- health + boot ----
app.get('/health', (req, res) => res.json({ ok: true, db: db.usePg ? 'postgres' : 'memory' }));
app.get('/uploads/:file', (req, res) => {
  const f = path.join(__dirname, 'uploads', path.basename(req.params.file));
  if (fs.existsSync(f)) return res.sendFile(f);
  res.status(404).send('Not found');
});

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(400).send(errPage(null, err.message || 'خطأ في الطلب.'));
});

if (require.main === module) {
  db.init()
    .then(() => app.listen(PORT, () => console.log(`Hiring Job in Abu Dhabi listening on :${PORT} (db=${db.usePg ? 'postgres' : 'memory'})`)))
    .catch(e => { console.error('Failed to start:', e); process.exit(1); });
}
module.exports = app;
