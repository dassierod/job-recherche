'use strict';

require('dotenv').config();

/**
 * Central configuration object.
 * All values are read from environment variables with safe defaults.
 */
const config = {
  gmail: {
    user: process.env.GMAIL_USER || '',
    appPassword: process.env.GMAIL_APP_PASSWORD || '',
    recipient: process.env.RECIPIENT_EMAIL || process.env.GMAIL_USER || '',
  },

  search: {
    keywords: (process.env.SEARCH_KEYWORDS || [
      'analyste en cybersécurité',
      'cybersecurity analyst',
      'analyste sécurité',
      'analyste cybersécurité',
      'security analyst',
      'cyber analyste',
    ].join(',')).split(',').map((k) => k.trim()).filter(Boolean),

    countryFilter: (process.env.COUNTRY_FILTER || 'canada').toLowerCase(),
  },

  sources: {
    linkedin: process.env.ENABLE_LINKEDIN !== 'false',
    indeed: process.env.ENABLE_INDEED !== 'false',
    otherSources: process.env.ENABLE_OTHER_SOURCES !== 'false',
  },

  scheduler: {
    cronSchedule: process.env.CRON_SCHEDULE || '0 8 * * *',
  },

  dryRun: process.env.DRY_RUN === 'true',

  http: {
    timeoutMs: parseInt(process.env.HTTP_TIMEOUT_MS || '15000', 10),
    retries: parseInt(process.env.HTTP_RETRIES || '3', 10),
  },

  log: {
    level: process.env.LOG_LEVEL || 'info',
  },

  data: {
    sentJobsPath: process.env.SENT_JOBS_PATH || './data/sentJobs.json',
  },
};

module.exports = config;
