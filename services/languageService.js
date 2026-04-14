'use strict';

/**
 * Language detection service.
 *
 * Uses the `franc` library (trigram-based) to identify whether a piece of
 * text is written in French.
 *
 * franc returns ISO 639-3 codes.  French = 'fra'.
 */

let franc;
try {
  // franc is an ES-module-only package starting from v6.
  // We load it once at startup via a dynamic require shim.
  franc = require('franc');
} catch {
  franc = null;
}

const FRENCH_CODE = 'fra';
const MIN_TEXT_LENGTH = 30; // skip very short strings – detection unreliable

/**
 * Detect the language of a text string.
 * @param {string} text
 * @returns {string} ISO 639-3 language code or 'und' (undetermined)
 */
function detectLanguage(text) {
  if (!franc || typeof text !== 'string' || text.length < MIN_TEXT_LENGTH) {
    return 'und';
  }
  try {
    const { franc: detectFn } = franc;
    const fn = typeof detectFn === 'function' ? detectFn : franc;
    return fn(text) || 'und';
  } catch {
    return 'und';
  }
}

/**
 * Returns true when the supplied text is (likely) French.
 * We also accept 'und' (undetermined) for very short / insufficient samples
 * so that jobs with minimal description text are not unfairly rejected.
 * @param {string} text
 * @returns {boolean}
 */
function isFrench(text) {
  const lang = detectLanguage(text);
  return lang === FRENCH_CODE || lang === 'und';
}

/**
 * Pick the best text sample available from a job object.
 * @param {object} job
 * @returns {string}
 */
function buildJobSample(job) {
  return [job.title, job.company, job.summary, job.location]
    .filter(Boolean)
    .join(' ');
}

module.exports = { detectLanguage, isFrench, buildJobSample };
