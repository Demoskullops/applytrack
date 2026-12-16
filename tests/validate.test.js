const { validateApplication, isIsoDate, isHttpUrl } = require('../server/validate');

describe('isIsoDate', () => {
  test('accepts real dates', () => expect(isIsoDate('2026-02-28')).toBe(true));
  test('rejects impossible dates', () => expect(isIsoDate('2026-02-30')).toBe(false));
  test('rejects wrong formats', () => {
    expect(isIsoDate('28.02.2026')).toBe(false);
    expect(isIsoDate('')).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });
});

describe('isHttpUrl', () => {
  test('accepts http and https', () => {
    expect(isHttpUrl('https://example.com/job/1')).toBe(true);
    expect(isHttpUrl('http://example.com')).toBe(true);
  });
  test('rejects other schemes and garbage', () => {
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpUrl('not a url')).toBe(false);
  });
});

describe('validateApplication', () => {
  const valid = { company: ' Acme GmbH ', position: 'Developer' };

  test('accepts a minimal valid application and trims text', () => {
    const { errors, value } = validateApplication(valid);
    expect(errors).toEqual([]);
    expect(value.company).toBe('Acme GmbH');
  });

  test('company and position are required', () => {
    const { errors } = validateApplication({});
    expect(errors).toEqual(expect.arrayContaining(['company is required', 'position is required']));
  });

  test('empty company is rejected', () => {
    expect(validateApplication({ company: '   ', position: 'x' }).errors).toContain('company must not be empty');
  });

  test('status and source must come from the allowed lists', () => {
    expect(validateApplication({ ...valid, status: 'hired' }).errors.join()).toMatch(/status must be one of/);
    expect(validateApplication({ ...valid, source: 'Facebook' }).errors.join()).toMatch(/source must be one of/);
  });

  test('dates must be YYYY-MM-DD, null clears a date', () => {
    expect(validateApplication({ ...valid, followUpDate: '31.12.2026' }).errors.join()).toMatch(/followUpDate/);
    expect(validateApplication({ ...valid, followUpDate: null }).value.followUpDate).toBeNull();
  });

  test('job URL must be http(s)', () => {
    expect(validateApplication({ ...valid, jobUrl: 'javascript:alert(1)' }).errors.join()).toMatch(/jobUrl/);
    expect(validateApplication({ ...valid, jobUrl: 'https://example.com' }).errors).toEqual([]);
  });

  test('length limits are enforced', () => {
    expect(validateApplication({ ...valid, notes: 'x'.repeat(501) }).errors.join()).toMatch(/notes is limited/);
  });

  test('document flags must be booleans', () => {
    expect(validateApplication({ ...valid, docCv: 'yes' }).errors.join()).toMatch(/docCv/);
  });

  test('partial mode allows missing required fields', () => {
    expect(validateApplication({ notes: 'only notes' }, { partial: true }).errors).toEqual([]);
  });
});
