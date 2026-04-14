'use strict';

/**
 * LinkedIn Source Adapter
 * ──────────────────────────────────────────────────────────────────────────────
 * STATUS: FALLBACK MODE
 *
 * LinkedIn does NOT offer a free, public job-search API for individual
 * developers or personal use cases.
 *
 * The official LinkedIn Jobs API is restricted to approved LinkedIn Marketing
 * Developer Platform (MDP) partners and requires a formal application and
 * partnership agreement.  It is not accessible to individual developers without
 * corporate approval.
 *
 * FALLBACK STRATEGY
 * -----------------
 * This adapter scrapes LinkedIn's public job-search HTML page
 * (https://www.linkedin.com/jobs/search/) which is rendered server-side and
 * accessible without authentication.  It extracts job card data (title,
 * company, location, URL) from the HTML response using Cheerio.
 *
 * IMPORTANT NOTES
 * ---------------
 * 1. LinkedIn's Terms of Service (Section 8.2) prohibit automated scraping.
 *    Use this adapter at your own risk and only for personal, non-commercial
 *    research purposes.
 * 2. LinkedIn aggressively rate-limits and blocks scrapers.  Expect partial
 *    or empty results when running frequently.
 * 3. The HTML structure may change without notice, breaking this adapter.
 * 4. A polite delay between requests and a realistic User-Agent header are
 *    included to minimise the likelihood of an immediate ban.
 */

const axios = require('axios');
const axiosRetry = require('axios-retry').default || require('axios-retry');
const cheerio = require('cheerio');
const config = require('../config/config');
const logger = require('../utils/logger');

const SOURCE_NAME = 'LinkedIn';
const BASE_URL = 'https://www.linkedin.com/jobs/search/';

// Polite browser-like headers
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'fr-CA,fr;q=0.9,en-CA;q=0.8,en;q=0.7',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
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
 * Build the LinkedIn job search URL for a given keyword.
 * @param {string} keyword
 * @returns {string}
 */
function buildSearchUrl(keyword) {
  const params = new URLSearchParams({
    keywords: keyword,
    location: 'Canada',
    f_TP: '1,2,3,4', // past month
    sortBy: 'DD', // most recent
  });
  return `${BASE_URL}?${params.toString()}`;
}

/**
 * Parse a LinkedIn job search HTML page.
 * @param {string} html
 * @param {string} keyword  – source keyword (for logging)
 * @returns {object[]} raw job objects
 */
function parseHtml(html, keyword) {
  const $ = cheerio.load(html);
  const jobs = [];

  // LinkedIn renders job cards inside <ul class="jobs-search__results-list">
  // or <div class="base-card"> elements on the public page.
  $('div.base-card, li.jobs-search-results__list-item').each((_, el) => {
    try {
      const title = $(el).find('h3.base-search-card__title, h3.job-result-card__title').text().trim();
      const company = $(el).find('h4.base-search-card__subtitle, h4.job-result-card__company-name').text().trim();
      const location = $(el).find('span.job-search-card__location, span.job-result-card__location').text().trim();
      const url =
        $(el).find('a.base-card__full-link, a.result-card__full-card-link').attr('href') || '';
      const postedAt = $(el).find('time').attr('datetime') || $(el).find('time').text().trim() || '';

      if (title) {
        jobs.push(normalizeJob({ title, company, location, url, postedAt, keyword }));
      }
    } catch (parseErr) {
      logger.debug(`[linkedin] Error parsing card: ${parseErr.message}`);
    }
  });

  logger.debug(`[linkedin] Parsed ${jobs.length} card(s) for keyword "${keyword}"`);
  return jobs;
}

/**
 * Normalize a raw LinkedIn job object into the standard schema.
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
    url: raw.url ? raw.url.split('?')[0] : '',
    summary: '',
    detectedLanguage: 'und', // will be set later by languageService
    _keyword: raw.keyword,
  };
}

/**
 * Fetch jobs from LinkedIn for all configured keywords.
 * @returns {Promise<object[]>}
 */
async function fetchJobs() {
  if (!config.sources.linkedin) {
    logger.info('[linkedin] Source disabled – skipping');
    return [];
  }

  logger.info('[linkedin] FALLBACK MODE – scraping public search pages (see adapter comments for limitations)');

  const allJobs = [];

  for (const keyword of config.search.keywords) {
    const url = buildSearchUrl(keyword);
    logger.debug(`[linkedin] Fetching: ${url}`);

    try {
      const response = await client.get(url);
      const jobs = parseHtml(response.data, keyword);
      allJobs.push(...jobs);
    } catch (err) {
      logger.warn(`[linkedin] Failed to fetch jobs for keyword "${keyword}": ${err.message}`);
    }

    // Polite delay between requests (1–2 seconds)
    await sleep(1000 + Math.random() * 1000);
  }

  logger.info(`[linkedin] Total raw jobs fetched: ${allJobs.length}`);
  return allJobs;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { fetchJobs, normalizeJob, SOURCE_NAME };
