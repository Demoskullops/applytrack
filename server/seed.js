/**
 * Demo data. All companies and people are FICTIONAL.
 * Run with: npm run seed (also happens automatically on the first start).
 */
const { openDb } = require('./db');

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * [company, position, city, source, status, appliedDaysAgo, followUpInDays, salary, contact, notes,
 *  [cv, letter, certs], responseAfterDays]
 */
const APPLICATIONS = [
  ['Nordlicht Software GmbH', 'Backend Developer (Java)', 'Berlin', 'StepStone', 'interview', 18, 3, '€60–70k', 'Anna Weber', 'Technical interview on Thursday, prepare system design.', [1, 1, 1], 6],
  ['Rheinwerk Systems AG', 'Software Engineer', 'Köln', 'LinkedIn', 'applied', 9, 5, '€62k', '', 'Applied via Easy Apply.', [1, 1, 0], null],
  ['Isar Dynamics GmbH', 'Fullstack Developer', 'München', 'Indeed.de', 'applied', 21, -2, '€65–75k', 'Jonas Keller', 'No answer yet, send a short reminder.', [1, 1, 1], null],
  ['Elbe Digital GmbH', 'DevOps Engineer', 'Hamburg', 'XING', 'offer', 35, 2, '€72k', 'Petra Hahn', 'Offer received, answer by Friday.', [1, 1, 1], 12],
  ['Spree Studio GmbH', 'Frontend Developer', 'Berlin', 'Company website', 'rejected', 28, null, '', '', 'Standard rejection email.', [1, 1, 0], 10],
  ['Main Cloud Services GmbH', 'Cloud Engineer', 'Frankfurt', 'LinkedIn', 'wishlist', null, 4, '€70k+', '', 'Needs AWS certificate on the CV.', [0, 0, 0], null],
  ['Neckar Maschinenbau GmbH', 'Embedded Software Engineer', 'Stuttgart', 'StepStone', 'applied', 14, 1, '€58–68k', 'Lena Brandt', 'Mention C++ project in the cover letter.', [1, 1, 1], null],
  ['Hansa Consulting Partners', 'IT Consultant', 'Hamburg', 'Referral', 'interview', 25, 6, '€60k', 'Sofia Lang', 'Referral from a former colleague.', [1, 1, 1], 8],
  ['Schwarzwald Elektronik GmbH', 'QA Automation Engineer', 'Stuttgart', 'Arbeitsagentur', 'rejected', 40, null, '', '', '', [1, 0, 0], 15],
  ['Brandenburg Cloud Labs', 'Junior Software Engineer', 'Berlin', 'LinkedIn', 'wishlist', null, null, '', '', 'Check if English is enough.', [0, 0, 0], null],
  ['Ruhrtech Holding', 'Data Engineer', 'Düsseldorf', 'StepStone', 'applied', 6, 8, '€64k', '', '', [1, 1, 1], null],
  ['Alster Medtech GmbH', 'Software Engineer (Medical)', 'Hamburg', 'Indeed.de', 'rejected', 33, null, '', 'Tim Roth', 'Position was filled internally.', [1, 1, 1], 20],
  ['Rhein Retail Group', 'Werkstudent Softwareentwicklung', 'Düsseldorf', 'XING', 'wishlist', null, 10, '€20/h', '', 'Part-time, 20 hours per week.', [0, 0, 0], null],
  ['Technisches Forschungsinstitut Süd', 'Research Software Engineer', 'München', 'Arbeitsagentur', 'interview', 16, -1, 'TV-L E13', 'Dr. Markus Vogel', 'Second round, bring references.', [1, 1, 1], 7],
];

/** Date string (ISO timestamp) `days` days before `now`. */
const ago = (now, days) => new Date(now - days * DAY_MS).toISOString();
const dateOnly = (now, days) => ago(now, days).slice(0, 10);

/**
 * Insert the demo data if the table is empty.
 * @param {import('better-sqlite3').Database} db
 * @param {Date} [now]
 * @returns {boolean} true if data was inserted
 */
function seed(db, now = new Date()) {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM applications').get();
  if (n > 0) return false;

  const insert = db.prepare(`INSERT INTO applications
    (company, position, city, source, status, applied_date, follow_up_date, job_url, salary, contact_name, notes,
     doc_cv, doc_letter, doc_certs, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?)`);
  const history = db.prepare('INSERT INTO status_history (application_id, status, changed_at) VALUES (?, ?, ?)');

  db.transaction(() => {
    APPLICATIONS.forEach(([company, position, city, source, status, appliedAgo, followIn, salary, contact, notes, docs, respAfter]) => {
      const created = appliedAgo === null ? 3 : appliedAgo + 3;
      const id = insert.run(
        company, position, city, source, status,
        appliedAgo === null ? null : dateOnly(now, appliedAgo),
        followIn === null ? null : dateOnly(now, -followIn),
        salary, contact, notes, docs[0], docs[1], docs[2], ago(now, created), ago(now, created),
      ).lastInsertRowid;
      history.run(id, 'wishlist', ago(now, created));
      if (appliedAgo !== null) history.run(id, 'applied', ago(now, appliedAgo));
      if (respAfter !== null) history.run(id, status, ago(now, appliedAgo - respAfter));
    });
  })();
  return true;
}

module.exports = { seed };

if (require.main === module) {
  const db = openDb();
  console.log(seed(db) ? 'Demo data inserted.' : 'Database already contains data, nothing to do.');
}
