'use strict';

const nodemailer = require('nodemailer');
const config = require('../config/config');
const logger = require('../utils/logger');

/* ─── HTML email builder ────────────────────────────────────────────────────── */

/**
 * Generate a clean HTML email body grouping jobs by source.
 * @param {object[]} jobs
 * @param {Date} runDate
 * @returns {string}
 */
function buildHtmlEmail(jobs, runDate) {
  const dateStr = runDate.toLocaleDateString('fr-CA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // Group by source
  const bySource = {};
  for (const job of jobs) {
    const src = job.source || 'Autre';
    if (!bySource[src]) bySource[src] = [];
    bySource[src].push(job);
  }

  const sourceSections = Object.entries(bySource)
    .map(([source, sourceJobs]) => {
      const cards = sourceJobs.map((j) => buildJobCard(j)).join('');
      return `
        <div class="source-section">
          <h2 class="source-header">${escHtml(source)}</h2>
          ${cards}
        </div>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Offres d'emploi – Analyste en cybersécurité</title>
<style>
  body{font-family:'Segoe UI',Arial,sans-serif;background:#f4f6f9;margin:0;padding:0;color:#222}
  .container{max-width:680px;margin:32px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.12)}
  .header{background:linear-gradient(135deg,#1a237e,#283593);color:#fff;padding:32px 40px}
  .header h1{margin:0 0 8px;font-size:24px;font-weight:700}
  .header p{margin:0;opacity:.85;font-size:14px}
  .badge{display:inline-block;background:rgba(255,255,255,.25);padding:4px 14px;border-radius:20px;font-size:13px;font-weight:600;margin-top:12px}
  .body{padding:32px 40px}
  .source-section{margin-bottom:40px}
  .source-header{font-size:17px;font-weight:700;color:#1a237e;border-bottom:2px solid #e8eaf6;padding-bottom:8px;margin:0 0 18px}
  .job-card{background:#f9fafb;border:1px solid #e0e3ed;border-radius:8px;padding:18px 20px;margin-bottom:14px;position:relative}
  .job-title{font-size:16px;font-weight:700;color:#1a237e;margin:0 0 4px}
  .job-title a{color:inherit;text-decoration:none}
  .job-title a:hover{text-decoration:underline}
  .job-meta{font-size:13px;color:#555;margin:0 0 10px}
  .job-meta span{margin-right:14px}
  .job-summary{font-size:13px;color:#444;line-height:1.5;margin:0 0 12px}
  .tag{display:inline-block;font-size:11px;padding:2px 8px;border-radius:12px;font-weight:600;margin-right:4px}
  .tag-source{background:#e8eaf6;color:#3949ab}
  .tag-lang{background:#e8f5e9;color:#2e7d32}
  .footer{background:#f0f2f8;padding:20px 40px;text-align:center;font-size:12px;color:#777}
  .footer a{color:#3949ab;text-decoration:none}
</style>
</head>
<body>
<div class="container">
  <div class="header">
    <h1>🔐 Offres – Analyste en cybersécurité</h1>
    <p>${escHtml(dateStr)}</p>
    <span class="badge">${jobs.length} nouvelle${jobs.length > 1 ? 's' : ''} offre${jobs.length > 1 ? 's' : ''} trouvée${jobs.length > 1 ? 's' : ''}</span>
  </div>
  <div class="body">
    ${sourceSections || '<p>Aucune offre trouvée cette fois-ci.</p>'}
  </div>
  <div class="footer">
    <p>Ce courriel a été généré automatiquement par <strong>job-recherche</strong>.</p>
    <p>Pour vous désabonner, arrêtez simplement le planificateur.</p>
  </div>
</div>
</body>
</html>`;
}

function buildJobCard(job) {
  const title = escHtml(job.title || 'Poste sans titre');
  const company = escHtml(job.company || 'Entreprise inconnue');
  const location = escHtml(job.location || 'Lieu non précisé');
  const date = job.postedAt ? escHtml(job.postedAt) : '';
  const summary = job.summary ? escHtml(job.summary.substring(0, 300)) + (job.summary.length > 300 ? '…' : '') : '';
  const url = job.url || '#';

  return `
  <div class="job-card">
    <p class="job-title"><a href="${escAttr(url)}">${title}</a></p>
    <p class="job-meta">
      <span>🏢 ${company}</span>
      <span>📍 ${location}</span>
      ${date ? `<span>📅 ${date}</span>` : ''}
    </p>
    ${summary ? `<p class="job-summary">${summary}</p>` : ''}
    <span class="tag tag-source">${escHtml(job.source || '?')}</span>
    <span class="tag tag-lang">🇫🇷 Français</span>
  </div>`;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escAttr(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;');
}

/* ─── Transporter ───────────────────────────────────────────────────────────── */

function createTransporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: config.gmail.user,
      pass: config.gmail.appPassword,
    },
  });
}

/**
 * Send the job digest email via Gmail.
 * @param {object[]} jobs
 * @param {Date} runDate
 * @returns {Promise<void>}
 */
async function sendJobEmail(jobs, runDate) {
  if (!config.gmail.user || !config.gmail.appPassword) {
    throw new Error('Gmail credentials are not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in .env');
  }

  const transporter = createTransporter();
  const html = buildHtmlEmail(jobs, runDate);

  const dateLabel = runDate.toISOString().split('T')[0];
  const subject = `[job-recherche] ${jobs.length} offre(s) Analyste Cybersécurité – ${dateLabel}`;

  const info = await transporter.sendMail({
    from: `"job-recherche 🔐" <${config.gmail.user}>`,
    to: config.recipient || config.gmail.recipient,
    subject,
    html,
  });

  logger.info(`[email] Sent successfully – messageId: ${info.messageId}`);
}

module.exports = { sendJobEmail, buildHtmlEmail, buildJobCard };
