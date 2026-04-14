'use strict';

const { jobKey, deduplicateJobs, markJobsAsSent } = require('../services/dedupeService');
const fs = require('fs');
const path = require('path');
const os = require('os');

// Redirect data path to a temp file for isolation
const TMP_DB = path.join(os.tmpdir(), `sentJobs_test_${Date.now()}.json`);

beforeEach(() => {
  process.env.SENT_JOBS_PATH = TMP_DB;
  if (fs.existsSync(TMP_DB)) fs.unlinkSync(TMP_DB);
  // Force config module to re-read env (config is cached, so we monkey-patch directly)
  const config = require('../config/config');
  config.data.sentJobsPath = TMP_DB;
});

afterAll(() => {
  if (fs.existsSync(TMP_DB)) fs.unlinkSync(TMP_DB);
});

const makeJob = (overrides = {}) => ({
  source: 'TestSource',
  title: 'Analyste en cybersécurité',
  company: 'Acme',
  location: 'Montréal, Québec',
  url: 'https://example.com/job/1',
  ...overrides,
});

describe('dedupeService', () => {
  describe('jobKey', () => {
    it('uses url as key when available', () => {
      const job = makeJob({ url: 'https://example.com/job/1' });
      expect(jobKey(job)).toBe('https://example.com/job/1');
    });

    it('uses title|company when url is missing', () => {
      const job = makeJob({ url: '' });
      expect(jobKey(job)).toContain('|');
      expect(jobKey(job)).toContain('analyste en cybersécurité');
    });
  });

  describe('deduplicateJobs', () => {
    it('returns all jobs when db is empty', () => {
      const jobs = [makeJob(), makeJob({ url: 'https://example.com/job/2' })];
      const { newJobs } = deduplicateJobs(jobs);
      expect(newJobs).toHaveLength(2);
    });

    it('removes intra-run duplicates', () => {
      const job = makeJob();
      const { newJobs } = deduplicateJobs([job, job]);
      expect(newJobs).toHaveLength(1);
    });

    it('removes previously sent jobs', () => {
      const job = makeJob();
      // Pre-populate sentJobs.json
      fs.writeFileSync(TMP_DB, JSON.stringify([jobKey(job)]), 'utf8');

      const { newJobs } = deduplicateJobs([job]);
      expect(newJobs).toHaveLength(0);
    });
  });

  describe('markJobsAsSent', () => {
    it('persists job keys to disk', () => {
      const job = makeJob({ url: 'https://example.com/job/99' });
      const { newJobs, sentSet } = deduplicateJobs([job]);
      markJobsAsSent(newJobs, sentSet);

      const stored = JSON.parse(fs.readFileSync(TMP_DB, 'utf8'));
      expect(stored).toContain(jobKey(job));
    });
  });
});
