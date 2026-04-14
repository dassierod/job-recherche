'use strict';

const { normalizeJob: linkedinNormalize } = require('../sources/linkedin');
const { normalizeJob: indeedNormalize } = require('../sources/indeed');
const { normalizeJob: otherNormalize } = require('../sources/otherSources');

const rawLinkedIn = {
  title: 'Analyste Cybersécurité',
  company: 'BanqueNationale',
  location: 'Montréal, QC',
  url: 'https://linkedin.com/jobs/view/999?trackingId=abc',
  postedAt: '2024-06-10',
  keyword: 'analyste cybersécurité',
};

const rawIndeed = {
  title: 'Security Analyst / Analyste sécurité',
  company: 'CyberFirme',
  location: 'Ottawa, ON',
  url: 'https://ca.indeed.com/viewjob?jk=xyz',
  postedAt: '',
  summary: 'Poste en cybersécurité.',
  keyword: 'analyste sécurité',
};

const rawOther = {
  title: 'Analyste en sécurité de l\'information',
  company: 'GouvernementQC',
  location: 'Québec, QC',
  url: 'https://www.jobboom.com/job/123',
  source: 'Jobboom',
  keyword: 'analyste sécurité',
};

describe('Source adapters – normalizeJob', () => {
  describe('LinkedIn adapter', () => {
    it('normalizes a raw LinkedIn job', () => {
      const job = linkedinNormalize(rawLinkedIn);
      expect(job.source).toBe('LinkedIn');
      expect(job.title).toBe('Analyste Cybersécurité');
      expect(job.company).toBe('BanqueNationale');
      expect(job.location).toBe('Montréal, QC');
      // URL should be stripped of query params
      expect(job.url).toBe('https://linkedin.com/jobs/view/999');
      expect(job.postedAt).toBe('2024-06-10');
      expect(job.detectedLanguage).toBe('und');
    });

    it('handles missing fields gracefully', () => {
      const job = linkedinNormalize({});
      expect(job.title).toBe('');
      expect(job.company).toBe('');
      expect(job.url).toBe('');
    });
  });

  describe('Indeed adapter', () => {
    it('normalizes a raw Indeed job', () => {
      const job = indeedNormalize(rawIndeed);
      expect(job.source).toBe('Indeed');
      expect(job.title).toBe('Security Analyst / Analyste sécurité');
      expect(job.summary).toBe('Poste en cybersécurité.');
      expect(job.detectedLanguage).toBe('und');
    });

    it('handles missing fields gracefully', () => {
      const job = indeedNormalize({});
      expect(job.title).toBe('');
      expect(job.summary).toBe('');
    });
  });

  describe('OtherSources adapter', () => {
    it('preserves the sub-source name', () => {
      const job = otherNormalize(rawOther);
      expect(job.source).toBe('Jobboom');
      expect(job.title).toBe("Analyste en sécurité de l'information");
    });

    it('falls back to AutresSources when no source provided', () => {
      const job = otherNormalize({ title: 'Test' });
      expect(job.source).toBe('AutresSources');
    });
  });
});
