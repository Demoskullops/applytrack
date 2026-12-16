/** Entry point: opens the database, seeds demo data on first start, starts the server. */
const { openDb } = require('./db');
const { seed } = require('./seed');
const { createApp } = require('./app');

const PORT = process.env.PORT || 3000;
const db = openDb(process.env.DB_FILE || undefined);
if (seed(db)) console.log('Demo data inserted (first start).');

createApp({ db }).listen(PORT, () => {
  console.log(`ApplyTrack running at http://localhost:${PORT}`);
});
