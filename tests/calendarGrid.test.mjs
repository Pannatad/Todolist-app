import assert from 'node:assert/strict';
import test from 'node:test';
import { monthWeeks, shiftDays, shiftMonths, weekDays } from '../src/utils/calendarGrid.js';

test('weeks start on Monday and cross month ends', () => {
    assert.deepEqual(weekDays('2026-12-24'), ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
    assert.equal(weekDays('2027-01-03')[0], '2026-12-28');
});

test('a month holds every week that touches it and no more', () => {
    const december = monthWeeks('2026-12-24');
    assert.equal(december.length, 5);
    assert.equal(december[0][0], '2026-11-30');
    assert.equal(december[4][6], '2027-01-03');
    // February 2027 starts on a Monday and fills four weeks exactly.
    assert.equal(monthWeeks('2027-02-10').length, 4);
    assert.equal(monthWeeks('2026-08-01').length, 6);
});

test('moving by days and months keeps to real dates', () => {
    assert.equal(shiftDays('2026-12-31', 1), '2027-01-01');
    assert.equal(shiftMonths('2027-01-31', 1), '2027-02-28');
    assert.equal(shiftMonths('2027-01-15', -1), '2026-12-15');
});
