'use strict';

const { buildHtmlEmail } = require('../services/emailService');

describe('emailService – buildHtmlEmail', () => {
  const runDate = new Date('2024-06-10T12:00:00Z');

  const mockJobs = [
    {
      source: 'LinkedIn',
      title: 'Analyste en cybersécurité',
      company: 'SécuriTech',
      location: 'Montréal, QC',
      postedAt: '2024-06-09',
      url: 'https://linkedin.com/jobs/view/123',
      summary: 'Rejoignez notre équipe de cybersécurité.',
      detectedLanguage: 'fra',
    },
    {
      source: 'Indeed',
      title: 'Analyste sécurité informatique',
      company: 'InfoSec Québec',
      location: 'Québec City, QC',
      postedAt: '',
      url: 'https://ca.indeed.com/viewjob?jk=abc',
      summary: '',
      detectedLanguage: 'fra',
    },
  ];

  it('returns a non-empty HTML string', () => {
    const html = buildHtmlEmail(mockJobs, runDate);
    expect(typeof html).toBe('string');
    expect(html.length).toBeGreaterThan(100);
  });

  it('contains DOCTYPE and html tags', () => {
    const html = buildHtmlEmail(mockJobs, runDate);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<html');
  });

  it('includes job titles', () => {
    const html = buildHtmlEmail(mockJobs, runDate);
    expect(html).toContain('Analyste en cybersécurité');
    expect(html).toContain('Analyste sécurité informatique');
  });

  it('includes source names', () => {
    const html = buildHtmlEmail(mockJobs, runDate);
    expect(html).toContain('LinkedIn');
    expect(html).toContain('Indeed');
  });

  it('contains clickable job URLs', () => {
    const html = buildHtmlEmail(mockJobs, runDate);
    expect(html).toContain('https://linkedin.com/jobs/view/123');
    expect(html).toContain('https://ca.indeed.com/viewjob?jk=abc');
  });

  it('shows total job count in badge', () => {
    const html = buildHtmlEmail(mockJobs, runDate);
    expect(html).toContain('2');
  });

  it('escapes HTML entities in job title', () => {
    const jobs = [{
      source: 'Test',
      title: '<script>alert("xss")</script>',
      company: 'Acme',
      location: 'Canada',
      url: 'https://example.com',
      summary: '',
    }];
    const html = buildHtmlEmail(jobs, runDate);
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;');
  });

  it('handles empty job list gracefully', () => {
    const html = buildHtmlEmail([], runDate);
    expect(html).toContain('Aucune offre');
  });
});
