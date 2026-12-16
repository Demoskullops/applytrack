/**
 * Input validation for job applications.
 * Pure functions, no database access: easy to unit test.
 */

const STATUSES = ['wishlist', 'applied', 'interview', 'offer', 'rejected'];
const SOURCES = ['StepStone', 'LinkedIn', 'Indeed.de', 'XING', 'Arbeitsagentur', 'Company website', 'Referral'];
const LIMITS = { company: 100, position: 100, city: 60, salary: 40, contactName: 80, notes: 500, jobUrl: 300 };

/** True for a real calendar date in the form YYYY-MM-DD. */
function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** True for an http(s) URL. */
function isHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch (e) {
    return false;
  }
}

/**
 * Validate and normalise application input.
 *
 * @param {object} input     Raw request body.
 * @param {object} [options]
 * @param {boolean} [options.partial=false]  When true, missing fields are allowed (used for updates).
 * @returns {{errors: string[], value: object}} `value` contains only valid, trimmed fields.
 */
function validateApplication(input, { partial = false } = {}) {
  const errors = [];
  const value = {};
  const body = input && typeof input === 'object' ? input : {};
  const has = (k) => body[k] !== undefined;

  // Required text fields
  ['company', 'position'].forEach((k) => {
    if (!has(k)) { if (!partial) errors.push(`${k} is required`); return; }
    const v = typeof body[k] === 'string' ? body[k].trim() : '';
    if (!v) errors.push(`${k} must not be empty`);
    else if (v.length > LIMITS[k]) errors.push(`${k} is limited to ${LIMITS[k]} characters`);
    else value[k] = v;
  });

  // Optional text fields
  ['city', 'salary', 'contactName', 'notes'].forEach((k) => {
    if (!has(k)) return;
    const v = body[k] === null ? '' : String(body[k]).trim();
    if (v.length > LIMITS[k]) errors.push(`${k} is limited to ${LIMITS[k]} characters`);
    else value[k] = v;
  });

  if (has('source')) {
    if (!SOURCES.includes(body.source)) errors.push(`source must be one of: ${SOURCES.join(', ')}`);
    else value.source = body.source;
  }
  if (has('status')) {
    if (!STATUSES.includes(body.status)) errors.push(`status must be one of: ${STATUSES.join(', ')}`);
    else value.status = body.status;
  }

  ['appliedDate', 'followUpDate'].forEach((k) => {
    if (!has(k)) return;
    if (body[k] === null || body[k] === '') value[k] = null;
    else if (!isIsoDate(body[k])) errors.push(`${k} must be a date in the form YYYY-MM-DD`);
    else value[k] = body[k];
  });

  if (has('jobUrl')) {
    const v = body.jobUrl === null ? '' : String(body.jobUrl).trim();
    if (v === '') value.jobUrl = '';
    else if (v.length > LIMITS.jobUrl || !isHttpUrl(v)) errors.push('jobUrl must be a valid http(s) URL');
    else value.jobUrl = v;
  }

  ['docCv', 'docLetter', 'docCerts'].forEach((k) => {
    if (!has(k)) return;
    if (typeof body[k] !== 'boolean') errors.push(`${k} must be true or false`);
    else value[k] = body[k];
  });

  return { errors, value };
}

module.exports = { validateApplication, isIsoDate, isHttpUrl, STATUSES, SOURCES, LIMITS };
