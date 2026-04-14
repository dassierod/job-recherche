'use strict';

const fs = require('fs');
const path = require('path');
const config = require('../config/config');
const logger = require('../utils/logger');

/**
 * Resolve the database path at call time (not at module load) so that
 * config.data.sentJobsPath can be overridden in tests.
 * @returns {string}
 */
function getDbPath() {
  return path.resolve(config.data.sentJobsPath);
}

/**
 * Load the sent-jobs store from disk.
 * @returns {Set<string>}
 */
function loadSentJobs() {
  const DB_PATH = getDbPath();
  try {
    if (!fs.existsSync(DB_PATH)) return new Set();
    const raw = fs.readFileSync(DB_PATH, 'utf8').trim();
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch (err) {
    logger.warn(`[dedupe] Could not load sentJobs.json – starting fresh: ${err.message}`);
    return new Set();
  }
}

/**
 * Persist the sent-jobs store to disk.
 * @param {Set<string>} sentSet
 */
function saveSentJobs(sentSet) {
  const DB_PATH = getDbPath();
  try {
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify([...sentSet], null, 2), 'utf8');
  } catch (err) {
    logger.error(`[dedupe] Could not save sentJobs.json: ${err.message}`);
  }
}

/**
 * Build a stable deduplication key for a job.
 * We use (url || title+company) so that the same posting from different sources
 * is considered a duplicate if it shares the same URL.
 * @param {object} job
 * @returns {string}
 */
function jobKey(job) {
  if (job.url) return job.url.trim().toLowerCase();
  return `${(job.title || '').toLowerCase().trim()}|${(job.company || '').toLowerCase().trim()}`;
}

/**
 * Remove jobs that have already been sent.
 *
 * @param {object[]} jobs
 * @returns {{ newJobs: object[], sentSet: Set<string> }}
 */
function deduplicateJobs(jobs) {
  const sentSet = loadSentJobs();
  const newJobs = [];
  const intraRunSeen = new Set();

  for (const job of jobs) {
    const key = jobKey(job);

    if (sentSet.has(key)) {
      logger.debug(`[dedupe] Already sent: ${key}`);
      continue;
    }
    if (intraRunSeen.has(key)) {
      logger.debug(`[dedupe] Duplicate within run: ${key}`);
      continue;
    }

    intraRunSeen.add(key);
    newJobs.push({ ...job, _dedupeKey: key });
  }

  logger.info(`[dedupe] ${newJobs.length} new job(s) after deduplication (${sentSet.size} already tracked)`);
  return { newJobs, sentSet };
}

/**
 * Mark a list of jobs as sent by persisting their keys.
 * @param {object[]} jobs
 * @param {Set<string>} sentSet
 */
function markJobsAsSent(jobs, sentSet) {
  for (const job of jobs) {
    sentSet.add(job._dedupeKey || jobKey(job));
  }
  saveSentJobs(sentSet);
  logger.info(`[dedupe] Marked ${jobs.length} job(s) as sent. Total tracked: ${sentSet.size}`);
}

module.exports = { deduplicateJobs, markJobsAsSent, jobKey };
