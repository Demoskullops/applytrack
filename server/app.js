/**
 * Express application: REST API + static frontend.
 *
 * Endpoints
 *   GET    /api/applications?q=&source=&status=   list (filterable)
 *   POST   /api/applications                       create
 *   GET    /api/applications/:id                   one application with status history
 *   PUT    /api/applications/:id                   update fields
 *   PATCH  /api/applications/:id/status            move to another status (Kanban)
 *   DELETE /api/applications/:id                   delete
 *   GET    /api/stats                              dashboard numbers and follow-ups
 */
const path = require('path');
const express = require('express');
const { validateApplication, STATUSES, SOURCES } = require('./validate');
const { computeStats, followUpState, dayString } = require('./stats');

/** Convert a database row to the JSON shape used by the API. */
function toApi(row, today) {
  const app = {
    id: row.id, company: row.company, position: row.position, city: row.city, source: row.source,
    status: row.status, appliedDate: row.applied_date, followUpDate: row.follow_up_date,
    jobUrl: row.job_url, salary: row.salary, contactName: row.contact_name, notes: row.notes,
    docCv: !!row.doc_cv, docLetter: !!row.doc_letter, docCerts: !!row.doc_certs,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
  app.followUp = followUpState(app, today);
  return app;
}

/**
 * Build the Express app.
 * @param {object} options
 * @param {import('better-sqlite3').Database} options.db  Open database.
 * @param {() => Date} [options.clock]                    Injectable clock (for tests).
 */
function createApp({ db, clock = () => new Date() }) {
  const app = express();
  app.use(express.json({ limit: '20kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  const today = () => dayString(clock());
  const getRow = db.prepare('SELECT * FROM applications WHERE id = ?');
  const addHistory = db.prepare('INSERT INTO status_history (application_id, status, changed_at) VALUES (?, ?, ?)');

  /** Parse and check the :id path parameter. */
  function findOr404(req, res) {
    const id = Number(req.params.id);
    const row = Number.isInteger(id) ? getRow.get(id) : undefined;
    if (!row) res.status(404).json({ error: 'Application not found' });
    return row;
  }

  // --- List -----------------------------------------------------------------
  app.get('/api/applications', (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 100);
    const source = String(req.query.source || '').trim();
    const status = String(req.query.status || '').trim();
    if (status && !STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status filter' });
    const like = `%${q}%`;
    const rows = db.prepare(`
      SELECT * FROM applications
      WHERE (company LIKE ? OR position LIKE ? OR city LIKE ?)
        AND (? = '' OR source = ?) AND (? = '' OR status = ?)
      ORDER BY updated_at DESC, id DESC`).all(like, like, like, source, source, status, status);
    const t = today();
    res.json({ count: rows.length, applications: rows.map((r) => toApi(r, t)) });
  });

  // --- Create ---------------------------------------------------------------
  app.post('/api/applications', (req, res) => {
    const { errors, value } = validateApplication(req.body);
    if (errors.length) return res.status(400).json({ error: errors.join('; '), errors });

    const now = clock().toISOString();
    const status = value.status || 'wishlist';
    const appliedDate = value.appliedDate !== undefined ? value.appliedDate : (status === 'wishlist' ? null : today());

    const info = db.prepare(`INSERT INTO applications
      (company, position, city, source, status, applied_date, follow_up_date, job_url, salary, contact_name, notes,
       doc_cv, doc_letter, doc_certs, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      value.company, value.position, value.city || '', value.source || 'Company website', status, appliedDate,
      value.followUpDate || null, value.jobUrl || '', value.salary || '', value.contactName || '', value.notes || '',
      value.docCv ? 1 : 0, value.docLetter ? 1 : 0, value.docCerts ? 1 : 0, now, now);
    addHistory.run(info.lastInsertRowid, status, now);
    res.status(201).json(toApi(getRow.get(info.lastInsertRowid), today()));
  });

  // --- Read one -------------------------------------------------------------
  app.get('/api/applications/:id', (req, res) => {
    const row = findOr404(req, res);
    if (!row) return;
    const history = db.prepare('SELECT status, changed_at AS changedAt FROM status_history WHERE application_id = ? ORDER BY id')
      .all(row.id);
    res.json({ ...toApi(row, today()), history });
  });

  /** Apply validated changes to a row and write a history entry when the status changed. */
  function applyUpdate(row, value) {
    const now = clock().toISOString();
    const next = {
      company: row.company, position: row.position, city: row.city, source: row.source, status: row.status,
      applied_date: row.applied_date, follow_up_date: row.follow_up_date, job_url: row.job_url, salary: row.salary,
      contact_name: row.contact_name, notes: row.notes, doc_cv: row.doc_cv, doc_letter: row.doc_letter, doc_certs: row.doc_certs,
    };
    const map = {
      company: 'company', position: 'position', city: 'city', source: 'source', status: 'status',
      appliedDate: 'applied_date', followUpDate: 'follow_up_date', jobUrl: 'job_url', salary: 'salary',
      contactName: 'contact_name', notes: 'notes',
    };
    Object.entries(map).forEach(([k, col]) => { if (value[k] !== undefined) next[col] = value[k]; });
    [['docCv', 'doc_cv'], ['docLetter', 'doc_letter'], ['docCerts', 'doc_certs']].forEach(([k, col]) => {
      if (value[k] !== undefined) next[col] = value[k] ? 1 : 0;
    });
    // Moving out of the wishlist sets the applied date if none is known.
    if (next.status !== 'wishlist' && !next.applied_date) next.applied_date = today();

    db.transaction(() => {
      db.prepare(`UPDATE applications SET company=@company, position=@position, city=@city, source=@source, status=@status,
        applied_date=@applied_date, follow_up_date=@follow_up_date, job_url=@job_url, salary=@salary,
        contact_name=@contact_name, notes=@notes, doc_cv=@doc_cv, doc_letter=@doc_letter, doc_certs=@doc_certs,
        updated_at=@updated_at WHERE id=@id`).run({ ...next, updated_at: now, id: row.id });
      if (next.status !== row.status) addHistory.run(row.id, next.status, now);
    })();
    return toApi(getRow.get(row.id), today());
  }

  // --- Update ---------------------------------------------------------------
  app.put('/api/applications/:id', (req, res) => {
    const row = findOr404(req, res);
    if (!row) return;
    const { errors, value } = validateApplication(req.body, { partial: true });
    if (errors.length) return res.status(400).json({ error: errors.join('; '), errors });
    res.json(applyUpdate(row, value));
  });

  // --- Move (Kanban) --------------------------------------------------------
  app.patch('/api/applications/:id/status', (req, res) => {
    const row = findOr404(req, res);
    if (!row) return;
    const status = req.body && req.body.status;
    if (!STATUSES.includes(status)) return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
    res.json(applyUpdate(row, { status }));
  });

  // --- Delete ---------------------------------------------------------------
  app.delete('/api/applications/:id', (req, res) => {
    const row = findOr404(req, res);
    if (!row) return;
    db.prepare('DELETE FROM applications WHERE id = ?').run(row.id);
    res.status(204).end();
  });

  // --- Stats ----------------------------------------------------------------
  app.get('/api/stats', (req, res) => {
    const t = today();
    const apps = db.prepare('SELECT * FROM applications').all().map((r) => toApi(r, t));
    const history = db.prepare('SELECT application_id, status, changed_at FROM status_history').all();
    res.json(computeStats(apps, history, t));
  });

  // --- Meta (lists used by the form) ----------------------------------------
  app.get('/api/meta', (req, res) => res.json({ statuses: STATUSES, sources: SOURCES }));

  // --- Errors ---------------------------------------------------------------
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown endpoint' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = { createApp };
