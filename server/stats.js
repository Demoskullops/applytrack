/**
 * Statistics and follow-up logic. Pure functions (no database access).
 */
const { STATUSES } = require('./validate');

const DAY_MS = 24 * 60 * 60 * 1000;
const RESPONSE_STATUSES = ['interview', 'offer', 'rejected'];
const SOON_DAYS = 7;

/** Date part (YYYY-MM-DD, UTC) of a Date. */
function dayString(date) {
  return date.toISOString().slice(0, 10);
}

/** Whole days from date string `a` to date string `b` (b - a). */
function daysBetween(a, b) {
  return Math.round((new Date(`${b.slice(0, 10)}T00:00:00Z`) - new Date(`${a.slice(0, 10)}T00:00:00Z`)) / DAY_MS);
}

/**
 * Follow-up state of one application.
 * Only open applications (wishlist, applied or interview) can need a follow-up.
 *
 * @param {{status:string, followUpDate:?string}} app
 * @param {string} today  YYYY-MM-DD
 * @returns {'overdue'|'soon'|null}
 */
function followUpState(app, today) {
  if (!app.followUpDate) return null;
  if (!['applied', 'interview', 'wishlist'].includes(app.status)) return null;
  const diff = daysBetween(today, app.followUpDate);
  if (diff < 0) return 'overdue';
  if (diff <= SOON_DAYS) return 'soon';
  return null;
}

/**
 * Compute dashboard statistics.
 *
 * @param {Array<{id:number,status:string,source:string,company:string,position:string,followUpDate:?string}>} apps
 * @param {Array<{application_id:number,status:string,changed_at:string}>} history  Status history rows.
 * @param {string} today  YYYY-MM-DD
 */
function computeStats(apps, history, today) {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const sourceCounts = {};
  apps.forEach((a) => {
    byStatus[a.status] += 1;
    sourceCounts[a.source] = (sourceCounts[a.source] || 0) + 1;
  });

  const appliedOrBeyond = apps.length - byStatus.wishlist;
  const responded = RESPONSE_STATUSES.reduce((sum, s) => sum + byStatus[s], 0);
  const responseRate = appliedOrBeyond > 0 ? Math.round((responded / appliedOrBeyond) * 100) : null;

  // Average days between "applied" and the first response, from the status history.
  const byApp = {};
  history.forEach((h) => { (byApp[h.application_id] = byApp[h.application_id] || []).push(h); });
  const waits = [];
  Object.values(byApp).forEach((rows) => {
    rows.sort((x, y) => x.changed_at.localeCompare(y.changed_at));
    const applied = rows.find((r) => r.status === 'applied');
    const response = applied && rows.find((r) => RESPONSE_STATUSES.includes(r.status) && r.changed_at >= applied.changed_at);
    if (applied && response) waits.push(daysBetween(applied.changed_at, response.changed_at));
  });
  const avgDaysToResponse = waits.length ? Math.round((waits.reduce((a, b) => a + b, 0) / waits.length) * 10) / 10 : null;

  const followUps = apps
    .map((a) => ({ id: a.id, company: a.company, position: a.position, status: a.status, followUpDate: a.followUpDate, state: followUpState(a, today) }))
    .filter((f) => f.state)
    .sort((x, y) => x.followUpDate.localeCompare(y.followUpDate));

  return {
    total: apps.length,
    byStatus,
    bySource: Object.entries(sourceCounts).map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count),
    responseRate,
    avgDaysToResponse,
    overdueCount: followUps.filter((f) => f.state === 'overdue').length,
    followUps,
  };
}

module.exports = { computeStats, followUpState, daysBetween, dayString, SOON_DAYS };
