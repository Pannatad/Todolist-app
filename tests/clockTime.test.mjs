import assert from 'node:assert/strict';
import test from 'node:test';
import { clampLength, fromClock, lengthLabel, parseClock, snapMinute, toClock, turnBetween, fitSpan } from '../src/utils/clockTime.js';

const at = (hours, minutes = 0) => hours * 60 + minutes;
const read = (text, options) => parseClock(text, { halfDays: true, ...options });

test('times are read the way people type them', () => {
    assert.equal(read('5pm'), at(17));
    assert.equal(read('5:30 p.m.'), at(17, 30));
    assert.equal(read('530p'), at(17, 30));
    assert.equal(read('5.30 PM'), at(17, 30));
    assert.equal(read('17:30'), at(17, 30));
    assert.equal(read('1730'), at(17, 30));
    assert.equal(read('12am'), 0);
    assert.equal(read('12 pm'), at(12));
    assert.equal(read('noon'), at(12));
    assert.equal(read('09:00', { near: at(20) }), at(9));
});

test('what is not a time is refused', () => {
    for (const text of ['', 'soon', '25', '9:75', '5 xm', '123456']) assert.equal(read(text), null, text);
});

test('a bare hour lands where it most likely belongs', () => {
    assert.equal(read('5', { near: at(9) }), at(17));
    assert.equal(read('12', { near: at(9) }), at(12));
    assert.equal(read('9', { near: at(10) }), at(9));
    assert.equal(read('9', { near: at(20) }), at(21));
    assert.equal(read('3', { near: at(1) }), at(3));
    assert.equal(parseClock('5', { halfDays: false }), at(5));
});

test('an end is the first such time after the start', () => {
    assert.equal(read('6:30', { after: at(17) }), at(18, 30));
    assert.equal(read('6:30', { after: at(5) }), at(6, 30));
    assert.equal(read('1', { after: at(23) }), at(1));
    assert.equal(read('5', { after: at(17) }), at(5));
});

test('clock strings and lengths survive the round trip', () => {
    assert.equal(toClock(fromClock('17:05')), '17:05');
    assert.equal(toClock(-15), '23:45');
    assert.equal(fromClock(''), at(9));
    assert.equal(lengthLabel(90), '1 hr 30 min');
    assert.equal(lengthLabel(120), '2 hr');
    assert.equal(lengthLabel(5), '5 min');
    assert.equal(clampLength(0), 5);
    assert.equal(clampLength(2000), 1435);
});

test('turning goes the short way round midnight', () => {
    assert.equal(turnBetween(at(23), at(1)), 120);
    assert.equal(turnBetween(at(1), at(23)), -120);
});

test('a dragged time rests on the quarter hour, or on a nearby event', () => {
    assert.equal(snapMinute(at(14, 6)), at(14));
    assert.equal(snapMinute(at(14, 8)), at(14, 15));
    assert.equal(snapMinute(at(14, 6), [at(14, 10)]), at(14, 10));
    assert.equal(snapMinute(at(14, 30), [at(14, 10)]), at(14, 30));
    assert.equal(snapMinute(at(23, 55)), 0);
});

test('a block that has to stay inside its day never runs past midnight', () => {
    const day = { from: 0, to: 24 * 60 };
    // Dragged late, it rests against midnight with its length intact.
    assert.deepEqual(fitSpan({ start: at(23, 30), length: 60 }, day, 'length'), { start: at(23), length: 60 });
    // Given an exact start, it gets shorter instead.
    assert.deepEqual(fitSpan({ start: at(23, 30), length: 60 }, day, 'start'), { start: at(23, 30), length: 30 });
    assert.deepEqual(fitSpan({ start: -5, length: 60 }, day, 'length'), { start: 0, length: 60 });
    assert.deepEqual(fitSpan({ start: at(23, 58), length: 60 }, day, 'start'), { start: at(23, 55), length: 5 });
});

test('an activity stays inside its block, and an event may cross midnight', () => {
    const block = { from: at(9), to: at(10) };
    assert.deepEqual(fitSpan({ start: at(8), length: 30 }, block, 'length'), { start: at(9), length: 30 });
    assert.deepEqual(fitSpan({ start: at(9, 45), length: 90 }, block, 'length'), { start: at(9), length: 60 });
    assert.deepEqual(fitSpan({ start: at(23, 30), length: 60 }), { start: at(23, 30), length: 60 });
    assert.deepEqual(fitSpan({ start: -15, length: 60 }), { start: at(23, 45), length: 60 });
});
