import test from 'node:test';
import assert from 'node:assert/strict';
import { describeDue } from '../src/components/taskDueFormat.js';

const at = (value) => new Date(value);
const now = at('2026-08-05T10:00:00');
const due = (value, options = {}) => describeDue(value, { now, ...options });

test('a deadline leads with its date and says how long is left', () => {
    assert.deepEqual(due('2026-08-08T12:00:00'), { lead: 'Aug 8', note: '3 days left', isLate: false });
    assert.deepEqual(due('2026-08-06T12:00:00'), { lead: 'Aug 6', note: '1 day left', isLate: false });
});

test('today leads with the time, and counts in hours', () => {
    assert.deepEqual(due('2026-08-05T14:00:00'), { lead: '2 PM', note: '4h left', isLate: false });
    assert.deepEqual(due('2026-08-05T10:20:00'), { lead: '10:20 AM', note: '<1h left', isLate: false });
    assert.deepEqual(due('2026-08-05'), { lead: 'Today', note: '13h left', isLate: false });
});

test('late work says by how much', () => {
    assert.deepEqual(due('2026-08-05T08:00:00'), { lead: '8 AM', note: '2h late', isLate: true });
    assert.deepEqual(due('2026-08-05T09:50:00'), { lead: '9:50 AM', note: '1h late', isLate: true });
    assert.deepEqual(due('2026-08-03T18:00:00'), { lead: 'Aug 3', note: '2 days late', isLate: true });
});

test('under a day heading the time is enough, and time left can lead instead', () => {
    assert.deepEqual(due('2026-08-05T14:00:00', { mode: 'time' }), { lead: '2 PM', note: '4h left', isLate: false });
    assert.deepEqual(due('2026-08-07T09:00:00', { mode: 'time' }), { lead: '9 AM', note: null, isLate: false });
    assert.deepEqual(due('2026-08-07', { mode: 'time' }), { lead: '2 days left', note: null, isLate: false });
    assert.deepEqual(due('2026-08-08T12:00:00', { mode: 'relative' }), { lead: '3 days left', note: 'Aug 8', isLate: false });
});

test('finished work keeps only its date, and a missing or broken deadline says nothing', () => {
    assert.deepEqual(due('2026-08-03T18:00:00', { completed: true }), { lead: 'Aug 3', note: null, isLate: false });
    assert.equal(due(null), null);
    assert.equal(due('not-a-date'), null);
});
