// ATS helpers: keyword extraction + match score between a CV and a job.
// Score = % of the job's keywords found in the CV (skills + summary + title).
function keywords(text) {
  if (!text) return [];
  return [...new Set(
    String(text).toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2)
  )];
}

function matchScore(cv, job) {
  const jobKeys = keywords((job.keywords || '') + ' ' + (job.title || '') + ' ' + (job.requirements || ''));
  if (!jobKeys.length) return { score: null, matched: [], missing: [] };
  const cvText = [cv.skills, cv.summary, cv.title, cv.experience, cv.education].join(' ').toLowerCase();
  const matched = jobKeys.filter(k => cvText.includes(k));
  const missing = jobKeys.filter(k => !cvText.includes(k));
  return { score: Math.round((matched.length / jobKeys.length) * 100), matched, missing };
}

module.exports = { keywords, matchScore };
