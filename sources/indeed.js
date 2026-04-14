'use strict';

/**
 * Indeed Source Adapter
 * ──────────────────────────────────────────────────────────────────────────────
 * STATUS: FALLBACK MODE
 *
 * Indeed previously offered a Publisher API, but it was shut down for new
 * registrations and is no longer available to individual developers.
 *
 * FALLBACK STRATEGY
 * -----------------
 * This adapter uses Indeed's public search URL (https://ca.indeed.com/jobs) and
 * parses the HTML results page using Cheerio.  Only the Canadian site
 * (ca.indeed.com) is queried to ensure results are Canada-specific.
 *
 * LIMITATIONS
 * -----------
 * - Indeed may return fewer results or block requests after repeated calls.
 * - The HTML structure may change without notice.
 * - Indeed's Terms of Service restrict automated access; use for personal
 *   non-commercial research only.
 */

const axios = require('axios');
const axiosRetry = require('axios-retry').default || require('axios-retry');
const cheerio = require('cheerio');
const config = require('../config/config');
const logger = require('../utils/logger');

const SOURCE_NAME = 'Indeed';
const BASE_URL = 'https://ca.indeed.com/jobs';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'fr-CA,fr;q=0.9,en-CA;q=0.8',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Encoding': 'gzip, deflate, br',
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

/**
 * Build the Indeed Canada search URL.
 * @param {string} keyword
 * @returns {string}
 */
function buildSearchUrl(keyword) {
  const params = new URLSearchParams({
    q: keyword,
    l: 'Canada',
    fromage: '7', // last 7 days
    sort: 'date',
    lang: 'fr', // prefer French interface
  });
  return `${BASE_URL}?${params.toString()}`;
}

/**
 * Parse Indeed search results HTML.
 * @param {string} html
 * @param {string} keyword
 * @returns {object[]}
 */
function parseHtml(html, keyword) {
  const $ = cheerio.load(html);
  const jobs = [];

  // Indeed uses data-jk attribute on job cards
  $('[data-jk], .job_seen_beacon, .tapItem').each((_, el) => {
    try {
      const titleEl = $(el).find('h2.jobTitle span[title], h2.jobTitle span:not([class]), .jobTitle span');
      const title = titleEl.first().text().trim() || $(el).find('h2.jobTitle').text().trim();

      const company =
        $(el).find('[data-testid="company-name"], .companyName, .company').first().text().trim();

      const location =
        $(el).find('[data-testid="text-location"], .companyLocation').first().text().trim();

      const jk = $(el).attr('data-jk') || $(el).find('[data-jk]').attr('data-jk') || '';
      const url = jk ? `https://ca.indeed.com/viewjob?jk=${jk}` : '';

      const postedAt = $(el).find('[data-testid="myJobsStateDate"], .date').first().text().trim();

      const snippet = $(el).find('.job-snippet, .summary').first().text().trim();

      if (title) {
        jobs.push(normalizeJob({ title, company, location, url, postedAt, summary: snippet, keyword }));
      }
    } catch (parseErr) {
      logger.debug(`[indeed] Error parsing card: ${parseErr.message}`);
    }
  });

  logger.debug(`[indeed] Parsed ${jobs.length} card(s) for keyword "${keyword}"`);
  return jobs;
}

/**
 * Normalize a raw Indeed job object into the standard schema.
 * @param {object} raw
 * @returns {object}
 */
function normalizeJob(raw) {
  return {
    source: SOURCE_NAME,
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

/**
 * Fetch jobs from Indeed Canada for all configured keywords.
 * @returns {Promise<object[]>}
 */
async function fetchJobs() {
  if (!config.sources.indeed) {
    logger.info('[indeed] Source disabled – skipping');
    return [];
  }

  logger.info('[indeed] FALLBACK MODE – scraping ca.indeed.com public search pages');

  const allJobs = [];

  for (const keyword of config.search.keywords) {
    const url = buildSearchUrl(keyword);
    logger.debug(`[indeed] Fetching: ${url}`);

    try {
      const response = await client.get(url);
      const jobs = parseHtml(response.data, keyword);
      allJobs.push(...jobs);
    } catch (err) {
      logger.warn(`[indeed] Failed to fetch jobs for keyword "${keyword}": ${err.message}`);
    }

    // Polite delay
    await sleep(1000 + Math.random() * 1000);
  }

  logger.info(`[indeed] Total raw jobs fetched: ${allJobs.length}`);
  return allJobs;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { fetchJobs, normalizeJob, SOURCE_NAME };
