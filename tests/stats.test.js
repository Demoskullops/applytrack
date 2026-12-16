const { computeStats, followUpState, daysBetween } = require('../server/stats');

const TODAY = '2026-06-10';
const app = (over) => ({ id: 1, company: 'A', position: 'P', source: 'StepStone', status: 'applied', followUpDate: null, ...over });

describe('daysBetween', () => {
  test('counts whole days', () => {
    expect(daysBetween('2026-06-10', '2026-06-13')).toBe(3);
    expect(daysBetween('2026-06-10', '2026-06-08')).toBe(-2);
    expect(daysBetween('2026-06-10T23:00:00Z', '2026-06-11T01:00:00Z')).toBe(1);
  });
});

describe('followUpState', () => {
  test('no date means no follow-up', () => expect(followUpState(app({}), TODAY)).toBeNull());
  test('a past date is overdue', () => expect(followUpState(app({ followUpDate: '2026-06-09' }), TODAY)).toBe('overdue'));
  test('today and the next 7 days are soon', () => {
    expect(followUpState(app({ followUpDate: TODAY }), TODAY)).toBe('soon');
    expect(followUpState(app({ followUpDate: '2026-06-17' }), TODAY)).toBe('soon');
  });
  test('more than 7 days ahead is not flagged', () => {
    expect(followUpState(app({ followUpDate: '2026-06-18' }), TODAY)).toBeNull();
  });
  test('finished applications never need a follow-up', () => {
    expect(followUpState(app({ status: 'rejected', followUpDate: '2026-06-01' }), TODAY)).toBeNull();
    expect(followUpState(app({ status: 'offer', followUpDate: '2026-06-01' }), TODAY)).toBeNull();
  });
});

describe('computeStats', () => {
  const apps = [
    app({ id: 1, status: 'wishlist' }),
    app({ id: 2, status: 'applied', followUpDate: '2026-06-01' }),
    app({ id: 3, status: 'interview', source: 'LinkedIn' }),
    app({ id: 4, status: 'offer', source: 'LinkedIn' }),
    app({ id: 5, status: 'rejected' }),
  ];
  const history = [
    { application_id: 3, status: 'applied', changed_at: '2026-05-01T10:00:00Z' },
    { application_id: 3, status: 'interview', changed_at: '2026-05-07T10:00:00Z' },
    { application_id: 4, status: 'applied', changed_at: '2026-05-01T10:00:00Z' },
    { application_id: 4, status: 'offer', changed_at: '2026-05-11T10:00:00Z' },
  ];
  const s = computeStats(apps, history, TODAY);

  test('counts by status and in total', () => {
    expect(s.total).toBe(5);
    expect(s.byStatus).toEqual({ wishlist: 1, applied: 1, interview: 1, offer: 1, rejected: 1 });
  });

  test('response rate = answered / applied-or-beyond', () => {
    expect(s.responseRate).toBe(75); // 3 of 4 (wishlist excluded)
  });

  test('average days to first response comes from the history', () => {
    expect(s.avgDaysToResponse).toBe(8); // (6 + 10) / 2
  });

  test('sources are counted and sorted', () => {
    expect(s.bySource[0]).toEqual({ source: 'StepStone', count: 3 });
  });

  test('overdue follow-ups are listed and counted', () => {
    expect(s.overdueCount).toBe(1);
    expect(s.followUps[0].id).toBe(2);
  });

  test('empty data gives null rates instead of errors', () => {
    const e = computeStats([], [], TODAY);
    expect(e.total).toBe(0);
    expect(e.responseRate).toBeNull();
    expect(e.avgDaysToResponse).toBeNull();
  });
});
