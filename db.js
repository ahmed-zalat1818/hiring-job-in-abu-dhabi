// Data layer: Postgres when DATABASE_URL is set, in-memory store otherwise.
// The in-memory mode lets the app boot and be verified locally without a
// database, and still starts EMPTY (0 jobs, 0 applications, ...).
// On Render, set DATABASE_URL to the Neon pooled connection string and the
// Postgres path is used automatically.
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const usePg = !!process.env.DATABASE_URL;
let pool = null;
if (usePg) {
  const { Pool } = require('pg');
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 5,
  });
}

// ---- in-memory store (same row shapes as Postgres) ----
const mem = {
  users: [], companies: [], jobs: [], applications: [], saved_jobs: [],
  cvs: [], subscription_requests: [], ads: [], alerts: [],
  seq: { users: 1, companies: 1, jobs: 1, applications: 1, saved_jobs: 1, cvs: 1, subscription_requests: 1, ads: 1, alerts: 1 },
};
function memInsert(table, row) {
  row.id = mem.seq[table]++;
  row.created_at = new Date().toISOString();
  mem[table].push(row);
  return { ...row };
}

async function init() {
  if (usePg) {
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await pool.query(schema);
  }
  await seedAdmin();
}

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL || 'admin@hiring-abu-dhabi.example';
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  const existing = await getUserByEmail(email);
  if (existing) return existing;
  const hash = await bcrypt.hash(password, 10);
  return createUser({ name: 'Admin', email, password_hash: hash, role: 'admin' });
}

// ---- users ----
async function getUserByEmail(email) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM users WHERE email=$1', [email]);
    return r.rows[0] || null;
  }
  return mem.users.find(u => u.email === email) || null;
}
async function getUserById(id) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM users WHERE id=$1', [id]);
    return r.rows[0] || null;
  }
  return mem.users.find(u => u.id === Number(id)) || null;
}
async function createUser({ name, email, password_hash, role, phone, cv_url }) {
  if (usePg) {
    const r = await pool.query(
      'INSERT INTO users(name,email,password_hash,role,phone,cv_url) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',
      [name, email, password_hash, role, phone || '', cv_url || '']);
    return r.rows[0];
  }
  return memInsert('users', { name, email, password_hash, role, phone: phone || '', cv_url: cv_url || '' });
}
// Update a user's profile fields (name, phone, cv_url). Additive-safe.
async function updateUser(id, fields) {
  if (usePg) {
    const keys = Object.keys(fields);
    const set = keys.map((k, i) => `${k}=$${i + 1}`).join(', ');
    const r = await pool.query(`UPDATE users SET ${set} WHERE id=$${keys.length + 1} RETURNING *`,
      [...Object.values(fields), id]);
    return r.rows[0];
  }
  const u = mem.users.find(x => x.id === Number(id));
  if (u) Object.assign(u, fields);
  return u;
}
async function listUsers(role) {
  if (usePg) {
    const r = role
      ? await pool.query('SELECT id,name,email,role,created_at FROM users WHERE role=$1 ORDER BY id DESC', [role])
      : await pool.query('SELECT id,name,email,role,created_at FROM users ORDER BY id DESC');
    return r.rows;
  }
  return mem.users.filter(u => !role || u.role === role).map(({ password_hash, ...u }) => u).reverse();
}

// ---- companies ----
async function getCompanyByUserId(userId) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM companies WHERE user_id=$1', [userId]);
    return r.rows[0] || null;
  }
  return mem.companies.find(c => c.user_id === Number(userId)) || null;
}
async function getCompanyById(id) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM companies WHERE id=$1', [id]);
    return r.rows[0] || null;
  }
  return mem.companies.find(c => c.id === Number(id)) || null;
}
async function createCompany(c) {
  if (usePg) {
    const r = await pool.query(
      `INSERT INTO companies(user_id,name,field,area,phone,website,description,plan,status)
       VALUES($1,$2,$3,$4,$5,$6,$7,'free','pending') RETURNING *`,
      [c.user_id, c.name, c.field || '', c.area || '', c.phone || '', c.website || '', c.description || '']);
    return r.rows[0];
  }
  return memInsert('companies', { ...c, plan: 'free', plan_expires_at: null, status: 'pending' });
}
// Admin approval workflow for companies (v5): pending -> approved/rejected.
// Existing companies are 'approved' (see schema.sql ALTER default).
async function updateCompanyStatus(id, status) {
  if (usePg) {
    const r = await pool.query(
      'UPDATE companies SET status=$1 WHERE id=$2 RETURNING *',
      [status, id]);
    return r.rows[0];
  }
  const c = mem.companies.find(x => x.id === Number(id));
  if (c) c.status = status;
  return c;
}
async function listCompanies() {
  if (usePg) {
    const r = await pool.query('SELECT * FROM companies ORDER BY id DESC');
    return r.rows;
  }
  return [...mem.companies].reverse();
}
async function updateCompanyPlan(id, plan, expiresAt) {
  if (usePg) {
    const r = await pool.query(
      'UPDATE companies SET plan=$1, plan_expires_at=$2 WHERE id=$3 RETURNING *',
      [plan, expiresAt, id]);
    return r.rows[0];
  }
  const c = mem.companies.find(x => x.id === Number(id));
  if (c) { c.plan = plan; c.plan_expires_at = expiresAt; }
  return c;
}

// ---- jobs ----
async function listJobs({ q, field, area, job_type, status = 'open', sort = 'newest' } = {}) {
  if (usePg) {
    const cond = [], vals = [];
    if (status) { vals.push(status); cond.push(`status=$${vals.length}`); }
    if (field) { vals.push(field); cond.push(`field=$${vals.length}`); }
    if (area) { vals.push(area); cond.push(`area=$${vals.length}`); }
    if (job_type) { vals.push(job_type); cond.push(`job_type=$${vals.length}`); }
    if (q) {
      vals.push(`%${q}%`);
      cond.push(`(title ILIKE $${vals.length} OR description ILIKE $${vals.length} OR field ILIKE $${vals.length})`);
    }
    const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
    const order = sort === 'oldest'
      ? 'ORDER BY created_at ASC, id ASC'
      : 'ORDER BY featured DESC, created_at DESC, id DESC';
    const r = await pool.query(`SELECT * FROM jobs ${where} ${order}`, vals);
    return r.rows;
  }
  const rows = mem.jobs.filter(j =>
    (!status || j.status === status) &&
    (!field || j.field === field) &&
    (!area || j.area === area) &&
    (!job_type || j.job_type === job_type) &&
    (!q || (j.title + ' ' + j.description + ' ' + j.field).includes(q))
  );
  if (sort === 'oldest') {
    return rows.sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || (a.id - b.id));
  }
  return rows.sort((a, b) => (b.featured - a.featured) || (new Date(b.created_at) - new Date(a.created_at)) || (b.id - a.id));
}
async function getJobById(id) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM jobs WHERE id=$1', [id]);
    return r.rows[0] || null;
  }
  return mem.jobs.find(j => j.id === Number(id)) || null;
}
async function createJob(j) {
  if (usePg) {
    const r = await pool.query(
      `INSERT INTO jobs(company_id,title,field,area,job_type,salary,description,requirements,benefits,keywords,featured,image_url)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [j.company_id, j.title, j.field, j.area, j.job_type, j.salary || '', j.description || '', j.requirements || '', j.benefits || '', j.keywords || '', !!j.featured, j.image_url || '']);
    return r.rows[0];
  }
  return memInsert('jobs', { ...j, featured: !!j.featured, status: 'open', image_url: j.image_url || '' });
}
async function updateJob(id, fields) {
  if (usePg) {
    const keys = Object.keys(fields);
    const set = keys.map((k, i) => `${k}=$${i + 1}`).join(', ');
    const r = await pool.query(`UPDATE jobs SET ${set} WHERE id=$${keys.length + 1} RETURNING *`,
      [...Object.values(fields), id]);
    return r.rows[0];
  }
  const j = mem.jobs.find(x => x.id === Number(id));
  if (j) Object.assign(j, fields);
  return j;
}
async function deleteJob(id) {
  if (usePg) { await pool.query('DELETE FROM jobs WHERE id=$1', [id]); return; }
  mem.jobs = mem.jobs.filter(j => j.id !== Number(id));
}
async function countJobsByCompany(companyId) {
  if (usePg) {
    const r = await pool.query("SELECT COUNT(*)::int AS n FROM jobs WHERE company_id=$1 AND status='open'", [companyId]);
    return r.rows[0].n;
  }
  return mem.jobs.filter(j => j.company_id === Number(companyId) && j.status === 'open').length;
}

// ---- applications ----
async function createApplication(a) {
  if (usePg) {
    const r = await pool.query(
      'INSERT INTO applications(job_id,seeker_id,cv_id,cv_file,phone,experience,message) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
      [a.job_id, a.seeker_id, a.cv_id || null, a.cv_file || '', a.phone || '', a.experience || '', a.message || '']);
    return r.rows[0];
  }
  return memInsert('applications', { ...a, status: 'new', phone: a.phone || '', experience: a.experience || '' });
}
// A seeker may apply to a given job only once (v5). Enforced in the route
// (no DB unique index, so an existing database with duplicates can still boot).
async function hasApplied(jobId, seekerId) {
  if (usePg) {
    const r = await pool.query('SELECT id FROM applications WHERE job_id=$1 AND seeker_id=$2 LIMIT 1', [jobId, seekerId]);
    return r.rows.length > 0;
  }
  return mem.applications.some(a => a.job_id === Number(jobId) && a.seeker_id === Number(seekerId));
}
async function listApplications({ jobId, seekerId } = {}) {
  if (usePg) {
    if (jobId) { const r = await pool.query('SELECT * FROM applications WHERE job_id=$1 ORDER BY id DESC', [jobId]); return r.rows; }
    if (seekerId) { const r = await pool.query('SELECT * FROM applications WHERE seeker_id=$1 ORDER BY id DESC', [seekerId]); return r.rows; }
    const r = await pool.query('SELECT * FROM applications ORDER BY id DESC');
    return r.rows;
  }
  return mem.applications.filter(a =>
    (!jobId || a.job_id === Number(jobId)) && (!seekerId || a.seeker_id === Number(seekerId))
  ).reverse();
}
async function updateApplicationStatus(id, status) {
  if (usePg) {
    const r = await pool.query('UPDATE applications SET status=$1 WHERE id=$2 RETURNING *', [status, id]);
    return r.rows[0];
  }
  const a = mem.applications.find(x => x.id === Number(id));
  if (a) a.status = status;
  return a;
}

// ---- saved jobs ----
async function saveJob(seekerId, jobId) {
  if (usePg) {
    await pool.query('INSERT INTO saved_jobs(seeker_id,job_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [seekerId, jobId]);
    return;
  }
  if (!mem.saved_jobs.some(s => s.seeker_id === Number(seekerId) && s.job_id === Number(jobId))) {
    memInsert('saved_jobs', { seeker_id: Number(seekerId), job_id: Number(jobId) });
  }
}
async function listSavedJobs(seekerId) {
  if (usePg) {
    const r = await pool.query('SELECT job_id FROM saved_jobs WHERE seeker_id=$1 ORDER BY id DESC', [seekerId]);
    return r.rows.map(r => r.job_id);
  }
  return mem.saved_jobs.filter(s => s.seeker_id === Number(seekerId)).map(s => s.job_id).reverse();
}

// ---- CVs (ATS) ----
async function createCv(c) {
  if (usePg) {
    const r = await pool.query(
      `INSERT INTO cvs(seeker_id,full_name,title,email,phone,area,summary,skills,experience,education,languages)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [c.seeker_id, c.full_name, c.title || '', c.email || '', c.phone || '', c.area || '', c.summary || '', c.skills || '', c.experience || '', c.education || '', c.languages || '']);
    return r.rows[0];
  }
  return memInsert('cvs', c);
}
async function listCvs(seekerId) {
  if (usePg) {
    const r = seekerId
      ? await pool.query('SELECT * FROM cvs WHERE seeker_id=$1 ORDER BY id DESC', [seekerId])
      : await pool.query('SELECT * FROM cvs ORDER BY id DESC');
    return r.rows;
  }
  return mem.cvs.filter(c => !seekerId || c.seeker_id === Number(seekerId)).reverse();
}
async function getCvById(id) {
  if (usePg) {
    const r = await pool.query('SELECT * FROM cvs WHERE id=$1', [id]);
    return r.rows[0] || null;
  }
  return mem.cvs.find(c => c.id === Number(id)) || null;
}
async function deleteCv(id) {
  if (usePg) { await pool.query('DELETE FROM cvs WHERE id=$1', [id]); return; }
  mem.cvs = mem.cvs.filter(c => c.id !== Number(id));
}

// ---- subscriptions ----
async function createSubscriptionRequest(companyId, plan) {
  if (usePg) {
    const r = await pool.query(
      'INSERT INTO subscription_requests(company_id,plan) VALUES($1,$2) RETURNING *', [companyId, plan]);
    return r.rows[0];
  }
  return memInsert('subscription_requests', { company_id: Number(companyId), plan, status: 'pending' });
}
async function listSubscriptionRequests() {
  if (usePg) {
    const r = await pool.query('SELECT * FROM subscription_requests ORDER BY id DESC');
    return r.rows;
  }
  return [...mem.subscription_requests].reverse();
}
async function updateSubscriptionRequest(id, status) {
  if (usePg) {
    const r = await pool.query('UPDATE subscription_requests SET status=$1 WHERE id=$2 RETURNING *', [status, id]);
    return r.rows[0];
  }
  const s = mem.subscription_requests.find(x => x.id === Number(id));
  if (s) s.status = status;
  return s;
}

// ---- ads ----
async function listAds(slot) {
  if (usePg) {
    const r = slot
      ? await pool.query('SELECT * FROM ads WHERE slot=$1 ORDER BY id DESC', [slot])
      : await pool.query('SELECT * FROM ads ORDER BY id DESC');
    return r.rows;
  }
  return mem.ads.filter(a => !slot || a.slot === slot).reverse();
}
async function createAd(a) {
  if (usePg) {
    const r = await pool.query(
      'INSERT INTO ads(slot,title,content,link) VALUES($1,$2,$3,$4) RETURNING *',
      [a.slot, a.title, a.content || '', a.link || '']);
    return r.rows[0];
  }
  return memInsert('ads', { ...a, active: true });
}
async function deleteAd(id) {
  if (usePg) { await pool.query('DELETE FROM ads WHERE id=$1', [id]); return; }
  mem.ads = mem.ads.filter(a => a.id !== Number(id));
}
async function toggleAd(id) {
  if (usePg) {
    const r = await pool.query('UPDATE ads SET active = NOT active WHERE id=$1 RETURNING *', [id]);
    return r.rows[0];
  }
  const a = mem.ads.find(x => x.id === Number(id));
  if (a) a.active = !a.active;
  return a;
}

// ---- job alerts (v3) ----
// Subscribers only: no emails are sent yet. createAlert returns null on a
// duplicate subscription (same email + field + area).
async function createAlert(a) {
  if (usePg) {
    const r = await pool.query(
      `INSERT INTO job_alerts(name,email,field,area) VALUES($1,$2,$3,$4)
       ON CONFLICT (email, field, area) DO NOTHING RETURNING *`,
      [a.name || '', (a.email || '').trim().toLowerCase(), a.field || '', a.area || '']);
    return r.rows[0] || null;
  }
  const email = (a.email || '').trim().toLowerCase();
  const dup = mem.alerts.find(x => x.email === email && (x.field || '') === (a.field || '') && (x.area || '') === (a.area || ''));
  if (dup) return null;
  return memInsert('alerts', { name: a.name || '', email, field: a.field || '', area: a.area || '' });
}
async function listAlerts() {
  if (usePg) {
    const r = await pool.query('SELECT * FROM job_alerts ORDER BY id DESC');
    return r.rows;
  }
  return [...mem.alerts].reverse();
}
async function deleteAlert(id) {
  if (usePg) { await pool.query('DELETE FROM job_alerts WHERE id=$1', [id]); return; }
  mem.alerts = mem.alerts.filter(x => x.id !== Number(id));
}

async function counts() {
  if (usePg) {
    const q = async (sql) => (await pool.query(sql)).rows[0].n;
    return {
      jobs: await q("SELECT COUNT(*)::int AS n FROM jobs WHERE status='open'"),
      applications: await q('SELECT COUNT(*)::int AS n FROM applications'),
      companies: await q('SELECT COUNT(*)::int AS n FROM companies'),
      seekers: await q("SELECT COUNT(*)::int AS n FROM users WHERE role='seeker'"),
      cvs: await q('SELECT COUNT(*)::int AS n FROM cvs'),
      ads: await q('SELECT COUNT(*)::int AS n FROM ads'),
    };
  }
  return {
    jobs: mem.jobs.filter(j => j.status === 'open').length,
    applications: mem.applications.length,
    companies: mem.companies.length,
    seekers: mem.users.filter(u => u.role === 'seeker').length,
    cvs: mem.cvs.length,
    ads: mem.ads.length,
  };
}

module.exports = {
  usePg, init, getUserByEmail, getUserById, createUser, updateUser, listUsers,
  getCompanyByUserId, getCompanyById, createCompany, listCompanies, updateCompanyPlan, updateCompanyStatus,
  listJobs, getJobById, createJob, updateJob, deleteJob, countJobsByCompany,
  createApplication, hasApplied, listApplications, updateApplicationStatus,
  saveJob, listSavedJobs,
  createCv, listCvs, getCvById, deleteCv,
  createSubscriptionRequest, listSubscriptionRequests, updateSubscriptionRequest,
  listAds, createAd, deleteAd, toggleAd,
  createAlert, listAlerts, deleteAlert,
  counts,
};
