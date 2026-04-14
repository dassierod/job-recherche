'use strict';

/**
 * Other Canadian Job Sources Adapter
 * ──────────────────────────────────────────────────────────────────────────────
 * This adapter aggregates jobs from additional Canadian job boards:
 *
 * 1. Jobboom (https://www.jobboom.com) – Quebec-focused, French-language jobs
 *    STATUS: FALLBACK MODE (HTML scraping)
 *
 * 2. Workopolis (https://www.workopolis.com) – Canadian job board
 *    STATUS: FALLBACK MODE (HTML scraping)
 *
 * 3. Jobillico (https://www.jobillico.com) – Quebec job board, strong French presence
 *    STATUS: FALLBACK MODE (HTML scraping)
 *
 * Each sub-source is implemented as an independent function and aggregated by
 * the main fetchJobs() export.
 *
 * LIMITATIONS
 * -----------
 * - All three use HTML scraping as no public API exists for individual developers.
 * - HTML structures may change; errors are caught and logged without crashing.
 * - Respect each site's robots.txt and Terms of Service for personal use only.
 */

const axios = require('axios');
const axiosRetry = require('axios-retry').default || require('axios-retry');
const cheerio = require('cheerio');
const config = require('../config/config');
const logger = require('../utils/logger');

const SOURCE_NAME = 'AutresSources';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'fr-CA,fr;q=0.9,en-CA;q=0.8',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

const client = axios.create({
  timeout: config.http.timeoutMs,
  headers: HEADERS,
});

axiosRetry(client, {
  retries: config.http.retries,
  retryDelay: axiosRetry.exponentialDelay,
  retryCondition: (err) =>
    axiosRetry.isNetworkOrIdempotentRequestError(err) ||
    (err.response && err.response.status >= 500),
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ── Jobboom ──────────────────────────────────────────────────────────────── */

async function fetchJobboom(keyword) {
  const url = `https://www.jobboom.com/emploi/?q=${encodeURIComponent(keyword)}&l=Canada&lang=fr`;
  logger.debug(`[jobboom] Fetching: ${url}`);

  try {
    const { data: html } = await client.get(url);
    const $ = cheerio.load(html);
    const jobs = [];

    $('.listingCard, .jobList-item, article.job-item').each((_, el) => {
      const title = $(el).find('h2, h3, .jobTitle, .listing-title').first().text().trim();
      const company = $(el).find('.company, .companyName, .listing-company').first().text().trim();
      const location = $(el).find('.location, .listing-location').first().text().trim();
      const href = $(el).find('a').attr('href') || '';
      const url = href.startsWith('http') ? href : `https://www.jobboom.com${href}`;

      if (title) {
        jobs.push(normalizeJob({ title, company, location, url, source: 'Jobboom', keyword }));
      }
    });

    logger.debug(`[jobboom] ${jobs.length} job(s) for "${keyword}"`);
    return jobs;
  } catch (err) {
    logger.warn(`[jobboom] Failed for "${keyword}": ${err.message}`);
    return [];
  }
}

/* ── Jobillico ───────────────────────────────────────────────────────────── */

async function fetchJobillico(keyword) {
  const url = `https://www.jobillico.com/recherche-emploi?skwd=${encodeURIComponent(keyword)}&cty=Canada`;
  logger.debug(`[jobillico] Fetching: ${url}`);

  try {
    const { data: html } = await client.get(url);
    const $ = cheerio.load(html);
    const jobs = [];

    $('.job-item, .offer-item, article.job').each((_, el) => {
      const title = $(el).find('h2, h3, .title, .job-title').first().text().trim();
      const company = $(el).find('.company, .employer, .company-name').first().text().trim();
      const location = $(el).find('.location, .city').first().text().trim();
      const href = $(el).find('a').attr('href') || '';
      const jobUrl = href.startsWith('http') ? href : `https://www.jobillico.com${href}`;

      if (title) {
        jobs.push(normalizeJob({ title, company, location, url: jobUrl, source: 'Jobillico', keyword }));
      }
    });

    logger.debug(`[jobillico] ${jobs.length} job(s) for "${keyword}"`);
    return jobs;
  } catch (err) {
    logger.warn(`[jobillico] Failed for "${keyword}": ${err.message}`);
    return [];
  }
}

/* ── Workopolis ──────────────────────────────────────────────────────────── */

async function fetchWorkopolis(keyword) {
  const url = `https://www.workopolis.com/jobsearch/find-jobs?ak=${encodeURIComponent(keyword)}&l=Canada&lang=fr`;
  logger.debug(`[workopolis] Fetching: ${url}`);

  try {
    const { data: html } = await client.get(url);
    const $ = cheerio.load(html);
    const jobs = [];

    $('.JobCard, .jobCard, .job-card, article[data-job-id]').each((_, el) => {
      const title = $(el).find('h2, h3, .JobCard-title, .jobTitle').first().text().trim();
      const company = $(el).find('.JobCard-company, .companyName, .company').first().text().trim();
      const location = $(el).find('.JobCard-location, .location').first().text().trim();
      const href = $(el).find('a').attr('href') || '';
      const jobUrl = href.startsWith('http') ? href : `https://www.workopolis.com${href}`;

      if (title) {
        jobs.push(normalizeJob({ title, company, location, url: jobUrl, source: 'Workopolis', keyword }));
      }
    });

    logger.debug(`[workopolis] ${jobs.length} job(s) for "${keyword}"`);
    return jobs;
  } catch (err) {
    logger.warn(`[workopolis] Failed for "${keyword}": ${err.message}`);
    return [];
  }
}

/* ── normalizeJob ─────────────────────────────────────────────────────────── */

function normalizeJob(raw) {
  return {
    source: raw.source || SOURCE_NAME,
    title: raw.title || '',
    company: raw.company || '',
    location: raw.location || '',
    postedAt: raw.postedAt || '',
    url: raw.url || '',
    summary: raw.summary || '',
    detectedLanguage: 'und',
    _keyword: raw.keyword,
  };
}

/* ── Main fetchJobs ───────────────────────────────────────────────────────── */

async function fetchJobs() {
  if (!config.sources.otherSources) {
    logger.info('[otherSources] Source disabled – skipping');
    return [];
  }

  logger.info('[otherSources] FALLBACK MODE – scraping Jobboom, Jobillico, Workopolis');

  const allJobs = [];

  for (const keyword of config.search.keywords) {
    const [jobboomJobs, jobilliciJobs, workopolisJobs] = await Promise.allSettled([
      fetchJobboom(keyword),
      fetchJobillico(keyword),
      fetchWorkopolis(keyword),
    ]);

    for (const result of [jobboomJobs, jobilliciJobs, workopolisJobs]) {
      if (result.status === 'fulfilled') allJobs.push(...result.value);
    }

    await sleep(800 + Math.random() * 800);
  }

  logger.info(`[otherSources] Total raw jobs fetched: ${allJobs.length}`);
  return allJobs;
}

module.exports = { fetchJobs, normalizeJob, SOURCE_NAME };
