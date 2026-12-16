/**
 * Database access layer (SQLite via better-sqlite3).
 */
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DEFAULT_FILE = path.join(__dirname, '..', 'data', 'applytrack.db');

/**
 * Open (and if necessary create) the database.
 * @param {string} [file] Path to the database file, or ':memory:' for tests.
 * @returns {import('better-sqlite3').Database}
 */
function openDb(file = DEFAULT_FILE) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS applications (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      company        TEXT NOT NULL,
      position       TEXT NOT NULL,
      city           TEXT NOT NULL DEFAULT '',
      source         TEXT NOT NULL DEFAULT 'Company website',
      status         TEXT NOT NULL DEFAULT 'wishlist',
      applied_date   TEXT,
      follow_up_date TEXT,
      job_url        TEXT NOT NULL DEFAULT '',
      salary         TEXT NOT NULL DEFAULT '',
      contact_name   TEXT NOT NULL DEFAULT '',
      notes          TEXT NOT NULL DEFAULT '',
      doc_cv         INTEGER NOT NULL DEFAULT 0,
      doc_letter     INTEGER NOT NULL DEFAULT 0,
      doc_certs      INTEGER NOT NULL DEFAULT 0,
      created_at     TEXT NOT NULL,
      updated_at     TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS status_history (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      status         TEXT NOT NULL,
      changed_at     TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_history_app ON status_history(application_id);
  `);
  return db;
}

module.exports = { openDb, DEFAULT_FILE };
