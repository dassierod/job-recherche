'use strict';

const config = require('../config/config');
const { isFrench, buildJobSample } = require('./languageService');
const logger = require('../utils/logger');

/**
 * Keywords that suggest a job is a cybersecurity analyst role.
 * The list is intentionally broad to cover French and English variants.
 */
const ROLE_KEYWORDS = [
  'cybersécurité',
  'cybersecurité',
  'cybersecurity',
  'cyber security',
  'sécurité informatique',
  'securite informatique',
  'analyste',
  'analyst',
  'sécurité',
  'securite',
  'infosec',
  'information security',
];

/**
 * Canadian province / territory identifiers used to validate location.
 */
const CANADA_IDENTIFIERS = [
  'canada',
  'québec',
  'quebec',
  'ontario',
  'british columbia',
  'colombie-britannique',
  'alberta',
  'manitoba',
  'saskatchewan',
  'nova scotia',
  'nouvelle-écosse',
  'new brunswick',
  'nouveau-brunswick',
  'newfoundland',
  'terre-neuve',
  'prince edward island',
  'île-du-prince-édouard',
  'northwest territories',
  'nunavut',
  'yukon',
  // common city abbreviations
  'montreal',
  'montréal',
  'toronto',
  'vancouver',
  'ottawa',
  'gatineau',
  'laval',
  'longueuil',
  'québec city',
  'ville de québec',
  'calgary',
  'edmonton',
  'winnipeg',
  'halifax',
  'remote', // remote jobs in Canada are still included
  'télétravail',
];

/**
 * Rejection reason codes (used for the rejection report).
 */
const REJECTION_REASONS = {
  NOT_CYBER: 'role_not_cybersecurity_analyst',
  NOT_CANADA: 'location_not_canada',
  NOT_FRENCH: 'language_not_french',
};

/**
 * Returns true when the job title/summary matches at least one role keyword.
 */
function matchesRoleKeyword(job) {
  const text = `${job.title} ${job.summary || ''}`.toLowerCase();
  return ROLE_KEYWORDS.some((kw) => text.includes(kw));
}

/**
 * Returns true when the job location refers to Canada.
 */
function isInCanada(job) {
  const location = (job.location || '').toLowerCase();
  if (!location) return true; // no location info – give benefit of the doubt
  return CANADA_IDENTIFIERS.some((id) => location.includes(id));
}

/**
 * Filter an array of raw job objects.
 *
 * @param {object[]} jobs  Raw job objects from source adapters
 * @returns {{ accepted: object[], rejected: { job: object, reason: string }[] }}
 */
function filterJobs(jobs) {
  const accepted = [];
  const rejected = [];

  for (const job of jobs) {
    if (!matchesRoleKeyword(job)) {
      rejected.push({ job, reason: REJECTION_REASONS.NOT_CYBER });
      logger.debug(`[filter] REJECTED (not cyber): "${job.title}" @ ${job.source}`);
      continue;
    }

    if (!isInCanada(job)) {
      rejected.push({ job, reason: REJECTION_REASONS.NOT_CANADA });
      logger.debug(`[filter] REJECTED (not Canada): "${job.title}" – ${job.location}`);
      continue;
    }

    const sample = buildJobSample(job);
    if (!isFrench(sample)) {
      rejected.push({ job, reason: REJECTION_REASONS.NOT_FRENCH });
      logger.debug(`[filter] REJECTED (not French): "${job.title}" @ ${job.source}`);
      continue;
    }

    accepted.push(job);
  }

  logger.info(`[filter] ${accepted.length} accepted, ${rejected.length} rejected out of ${jobs.length} total`);
  return { accepted, rejected };
}

/**
 * Build a human-readable rejection report string.
 * @param {{ job: object, reason: string }[]} rejectedList
 * @returns {string}
 */
function buildRejectionReport(rejectedList) {
  if (!rejectedList.length) return 'No jobs were rejected.';

  const byReason = {};
  for (const { job, reason } of rejectedList) {
    if (!byReason[reason]) byReason[reason] = [];
    byReason[reason].push(job);
  }

  const lines = ['=== Rejection Report ==='];
  for (const [reason, jobs] of Object.entries(byReason)) {
    lines.push(`\n[${reason}] (${jobs.length} job(s))`);
    for (const j of jobs) {
      lines.push(`  - "${j.title}" @ ${j.company || 'N/A'} (${j.source})`);
    }
  }
  return lines.join('\n');
}

module.exports = {
  filterJobs,
  buildRejectionReport,
  matchesRoleKeyword,
  isInCanada,
  REJECTION_REASONS,
};
