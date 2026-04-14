'use strict';

require('dotenv').config();

const cron = require('node-cron');
const config = require('./config/config');
const logger = require('./utils/logger');

const linkedin = require('./sources/linkedin');
const indeed = require('./sources/indeed');
const otherSources = require('./sources/otherSources');

const { filterJobs, buildRejectionReport } = require('./services/filterService');
const { deduplicateJobs, markJobsAsSent } = require('./services/dedupeService');
const { sendJobEmail } = require('./services/emailService');

/* ─── Main job-search run ──────────────────────────────────────────────────── */

/**
 * Run a full job-search cycle:
 * 1. Fetch from all enabled sources (LinkedIn first, then Indeed, then others)
 * 2. Filter by role, location, and language
 * 3. Deduplicate against already-sent jobs
 * 4. Send digest email (or print in dry-run mode)
 * 5. Persist newly sent jobs
 */
async function runJobSearch() {
  const runDate = new Date();
  logger.info(`\n${'='.repeat(60)}`);
  logger.info(`[run] Job search started at ${runDate.toISOString()}`);
  logger.info(`[run] Dry-run: ${config.dryRun}`);
  logger.info('='.repeat(60));

  /* ── 1. Fetch ─────────────────────────────────────────────────────────── */

  const rawJobs = [];

  // LinkedIn (highest priority)
  try {
    const linkedinJobs = await linkedin.fetchJobs();
    rawJobs.push(...linkedinJobs);
    logger.info(`[run] LinkedIn returned ${linkedinJobs.length} raw job(s)`);
  } catch (err) {
    logger.error(`[run] LinkedIn adapter error: ${err.message}`);
  }

  // Indeed (second priority)
  try {
    const indeedJobs = await indeed.fetchJobs();
    rawJobs.push(...indeedJobs);
    logger.info(`[run] Indeed returned ${indeedJobs.length} raw job(s)`);
  } catch (err) {
    logger.error(`[run] Indeed adapter error: ${err.message}`);
  }

  // Other sources (third priority)
  try {
    const otherJobs = await otherSources.fetchJobs();
    rawJobs.push(...otherJobs);
    logger.info(`[run] Other sources returned ${otherJobs.length} raw job(s)`);
  } catch (err) {
    logger.error(`[run] Other sources adapter error: ${err.message}`);
  }

  logger.info(`[run] Total raw jobs collected: ${rawJobs.length}`);

  /* ── 2. Filter ────────────────────────────────────────────────────────── */

  const { accepted, rejected } = filterJobs(rawJobs);
  logger.info(buildRejectionReport(rejected));

  /* ── 3. Deduplicate ───────────────────────────────────────────────────── */

  const { newJobs, sentSet } = deduplicateJobs(accepted);

  /* ── 4. Send / Print ──────────────────────────────────────────────────── */

  if (newJobs.length === 0) {
    logger.info('[run] No new jobs to report. Nothing sent.');
    return;
  }

  if (config.dryRun) {
    logger.info('\n[DRY-RUN] ──── Jobs that would be emailed ────');
    for (const job of newJobs) {
      logger.info(
        `  [${job.source}] "${job.title}" @ ${job.company || 'N/A'} – ${job.location || 'N/A'}\n    URL: ${job.url || 'N/A'}`
      );
    }
    logger.info(`[DRY-RUN] Total: ${newJobs.length} job(s) – email NOT sent`);
    return;
  }

  try {
    await sendJobEmail(newJobs, runDate);
    markJobsAsSent(newJobs, sentSet);
    logger.info(`[run] Successfully emailed ${newJobs.length} job(s)`);
  } catch (err) {
    logger.error(`[run] Failed to send email: ${err.message}`);
    // Do NOT mark as sent so they will be included next run
  }

  logger.info('[run] Job search cycle complete');
}

/* ─── Entrypoint ──────────────────────────────────────────────────────────── */

// Run immediately on startup
runJobSearch().catch((err) => logger.error(`[startup] Unhandled error: ${err.message}`));

// Then schedule for subsequent runs
const schedule = config.scheduler.cronSchedule;
logger.info(`[scheduler] Scheduling daily run with cron: "${schedule}"`);

cron.schedule(schedule, () => {
  runJobSearch().catch((err) => logger.error(`[cron] Unhandled error: ${err.message}`));
});
