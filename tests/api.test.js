const request = require('supertest');
const { openDb } = require('../server/db');
const { seed } = require('../server/seed');
const { createApp } = require('../server/app');

const NOW = new Date('2026-06-10T12:00:00Z');
let db;
let app;

beforeEach(() => {
  db = openDb(':memory:');
  seed(db, NOW);
  app = createApp({ db, clock: () => NOW });
});
afterEach(() => db.close());

describe('GET /api/applications', () => {
  test('TC1: lists all seeded applications', async () => {
    const res = await request(app).get('/api/applications');
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(14);
    expect(res.body.applications[0]).toHaveProperty('company');
  });

  test('TC2: search finds by company, position or city', async () => {
    const byCompany = await request(app).get('/api/applications').query({ q: 'Nordlicht' });
    expect(byCompany.body.count).toBe(1);
    const byCity = await request(app).get('/api/applications').query({ q: 'Hamburg' });
    expect(byCity.body.count).toBeGreaterThan(1);
    const none = await request(app).get('/api/applications').query({ q: 'zzzz-nothing' });
    expect(none.body.count).toBe(0);
  });

  test('filters by source and by status', async () => {
    const res = await request(app).get('/api/applications').query({ source: 'LinkedIn' });
    res.body.applications.forEach((a) => expect(a.source).toBe('LinkedIn'));
    const st = await request(app).get('/api/applications').query({ status: 'offer' });
    expect(st.body.count).toBe(1);
  });

  test('rejects an unknown status filter', async () => {
    expect((await request(app).get('/api/applications').query({ status: 'hired' })).status).toBe(400);
  });

  test('search text is treated as data, not SQL', async () => {
    const res = await request(app).get('/api/applications').query({ q: "'; DROP TABLE applications;--" });
    expect(res.status).toBe(200);
    expect(db.prepare('SELECT COUNT(*) AS n FROM applications').get().n).toBe(14);
  });

  test('follow-up state is calculated for each application', async () => {
    const res = await request(app).get('/api/applications');
    const states = new Set(res.body.applications.map((a) => a.followUp));
    expect(states.has('overdue')).toBe(true);
    expect(states.has('soon')).toBe(true);
  });
});

describe('POST /api/applications', () => {
  const body = { company: 'Test GmbH', position: 'Tester', city: 'Bonn', source: 'XING' };

  test('TC3: creates an application (201) with a wishlist history entry', async () => {
    const res = await request(app).post('/api/applications').send(body);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('wishlist');
    expect(res.body.appliedDate).toBeNull();
    const detail = await request(app).get(`/api/applications/${res.body.id}`);
    expect(detail.body.history).toHaveLength(1);
  });

  test('TC4: missing required fields are rejected (400)', async () => {
    const res = await request(app).post('/api/applications').send({ company: 'No position' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/position is required/);
  });

  test('creating directly as "applied" sets today as the applied date', async () => {
    const res = await request(app).post('/api/applications').send({ ...body, status: 'applied' });
    expect(res.body.appliedDate).toBe('2026-06-10');
  });

  test('400 for malformed JSON', async () => {
    const res = await request(app).post('/api/applications').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
  });
});

describe('PUT and PATCH', () => {
  test('TC5: PUT updates only the given fields', async () => {
    const res = await request(app).put('/api/applications/1').send({ notes: 'Updated note', docCv: false });
    expect(res.status).toBe(200);
    expect(res.body.notes).toBe('Updated note');
    expect(res.body.docCv).toBe(false);
    expect(res.body.company).toBe('Nordlicht Software GmbH');
  });

  test('PUT validates input', async () => {
    const res = await request(app).put('/api/applications/1').send({ followUpDate: 'tomorrow' });
    expect(res.status).toBe(400);
  });

  test('TC6: PATCH status moves the card and writes history', async () => {
    const res = await request(app).patch('/api/applications/6/status').send({ status: 'applied' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('applied');
    expect(res.body.appliedDate).toBe('2026-06-10'); // moved out of the wishlist
    const detail = await request(app).get('/api/applications/6');
    expect(detail.body.history.map((h) => h.status)).toEqual(['wishlist', 'applied']);
  });

  test('PATCH with an invalid status is rejected', async () => {
    expect((await request(app).patch('/api/applications/6/status').send({ status: 'hired' })).status).toBe(400);
  });

  test('the same status again does not add a history entry', async () => {
    await request(app).patch('/api/applications/6/status').send({ status: 'wishlist' });
    const detail = await request(app).get('/api/applications/6');
    expect(detail.body.history).toHaveLength(1);
  });

  test('404 for an unknown id', async () => {
    expect((await request(app).put('/api/applications/9999').send({ notes: 'x' })).status).toBe(404);
    expect((await request(app).patch('/api/applications/9999/status').send({ status: 'offer' })).status).toBe(404);
    expect((await request(app).get('/api/applications/abc')).status).toBe(404);
  });
});

describe('DELETE', () => {
  test('TC7: deletes the application and its history', async () => {
    const res = await request(app).delete('/api/applications/2');
    expect(res.status).toBe(204);
    expect((await request(app).get('/api/applications/2')).status).toBe(404);
    expect(db.prepare('SELECT COUNT(*) AS n FROM status_history WHERE application_id = 2').get().n).toBe(0);
  });

  test('404 when deleting twice', async () => {
    await request(app).delete('/api/applications/2');
    expect((await request(app).delete('/api/applications/2')).status).toBe(404);
  });
});

describe('GET /api/stats', () => {
  test('TC8: returns totals, response rate and follow-ups', async () => {
    const res = await request(app).get('/api/stats');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(14);
    expect(res.body.byStatus.wishlist).toBe(3);
    expect(res.body.responseRate).toBe(64); // 7 of 11 applied
    expect(res.body.avgDaysToResponse).toBeGreaterThan(0);
    expect(res.body.overdueCount).toBe(2);
  });

  test('statistics change after a status move', async () => {
    await request(app).patch('/api/applications/3/status').send({ status: 'interview' });
    const res = await request(app).get('/api/stats');
    expect(res.body.byStatus.interview).toBe(4);
  });

  test('meta endpoint lists the allowed values', async () => {
    const res = await request(app).get('/api/meta');
    expect(res.body.statuses).toContain('interview');
    expect(res.body.sources).toContain('StepStone');
  });
});
