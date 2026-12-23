import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultDueTime, formatDue } from '../src/utils/dueTime.js';

test('a day on its own is due at 9 AM', () => {
    const now = new Date(2026, 11, 24, 15, 30);
    assert.equal(defaultDueTime('2026-12-25', now), '09:00');
    assert.equal(defaultDueTime('2026-12-24', new Date(2026, 11, 24, 8, 59)), '09:00');
});

test('a task added for today after 9 AM is not already late', () => {
    assert.equal(defaultDueTime('2026-12-24', new Date(2026, 11, 24, 9, 0)), '23:59');
    assert.equal(defaultDueTime('2026-12-24', new Date(2026, 11, 24, 22, 10)), '23:59');
});

test('a due date names the year only when it is another one', () => {
    const now = new Date(2026, 11, 24);
    assert.doesNotMatch(formatDue('2026-12-28', '17:00', now), /2026/);
    assert.match(formatDue('2027-01-04', '17:00', now), /2027/);
});
