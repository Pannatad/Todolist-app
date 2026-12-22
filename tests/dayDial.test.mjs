import test from 'node:test';
import assert from 'node:assert/strict';

import {
    agendaSpan, angleOfMinute, buildAgenda, buildDialSegments, dueDistance, entryFor, minuteAtPoint, pointAt, sectorPath,
    shortTime, spellMinutes,
} from '../src/utils/dayDial.js';

const at = (hours, minutes = 0) => new Date(2026, 11, 22, hours, minutes);
const entry = (id, start, minutes) => ({
    item: { id, title: id }, start, end: new Date(start.getTime() + minutes * 60000),
});

test('noon sits at the top, 6 PM on the right and midnight at the bottom', () => {
    assert.equal(angleOfMinute(720), 0);
    assert.equal(angleOfMinute(18 * 60), Math.PI / 2);
    const midnight = pointAt(100, angleOfMinute(0));
    assert.ok(Math.abs(midnight.x) < 1e-9);
    assert.equal(midnight.y, 100);
});

test('a point on the dial maps back to its quarter hour', () => {
    for (const minute of [0, 15, 360, 555, 720, 1080, 1425]) {
        const { x, y } = pointAt(160, angleOfMinute(minute + 7));
        assert.equal(minuteAtPoint(x, y), minute);
    }
});

test('only overlapping entries share the ring', () => {
    const segments = buildDialSegments([
        entry('a', at(9), 60), entry('b', at(9, 30), 60), entry('c', at(12), 30),
    ]);
    assert.deepEqual(segments.map(({ lane, lanes }) => [lane, lanes]), [[0, 2], [1, 2], [0, 1]]);
});

test('an entry that runs past midnight stops at the end of the dial', () => {
    const [segment] = buildDialSegments([entry('late', at(23), 180)]);
    assert.equal(segment.from, 23 * 60);
    assert.equal(segment.to, 24 * 60);
});

test('very short segments still produce a finite path', () => {
    const path = sectorPath({ from: 0, to: 0.01, inner: 140, outer: 170 });
    assert.doesNotMatch(path, /NaN|Infinity/);
});

const outline = (rows) => rows.map((row) => row.type === 'gap'
    ? `${row.open ? `${row.minutes} free` : 'space'} ${row.state}` : `${row.entry.item.id} ${row.state}`);

test('the ribbon keeps every entry and offers only the open time still ahead', () => {
    const rows = buildAgenda([
        entry('gym', at(7), 60), entry('class', at(10), 120), entry('call', at(12, 30), 30), entry('review', at(14), 60),
    ], at(9));
    assert.deepEqual(outline(rows), [
        'gym past', '60 free now', 'class next', 'space next', 'call next', '60 free next', 'review next',
    ]);
    assert.equal(rows[1].elapsed, 0.5);
    assert.equal(rows[1].start.getHours(), 9);
});

test('an entry in progress is now, and its end starts the next opening', () => {
    const rows = buildAgenda([entry('class', at(8, 30), 60), entry('lab', at(11), 60)], at(9));
    assert.deepEqual([rows[0].state, rows[0].elapsed], ['now', 0.5]);
    assert.deepEqual([rows[1].type, rows[1].minutes, rows[1].start.getHours()], ['gap', 90, 9]);
});

test('time before the first entry counts from now, and gone gaps are not offered', () => {
    assert.deepEqual(outline(buildAgenda([entry('class', at(10), 60)], at(8))), ['120 free now', 'class next']);
    assert.deepEqual(outline(buildAgenda([entry('gym', at(7), 60), entry('class', at(10), 60)], at(12))), ['gym past', 'space past', 'class past']);
    assert.deepEqual(buildAgenda([], at(8)), []);
});

test('longer blocks stand taller and finished ones step back', () => {
    const span = (minutes, state = 'next') => agendaSpan({ type: 'event', state, entry: entry('x', at(10), minutes) });
    assert.ok(span(30) < span(60) && span(60) < span(120) && span(120) < span(240));
    assert.ok(span(240, 'past') < span(30));
    assert.ok(span(24 * 60) <= 9);
});

test('a priority finds its hour by linked task or by name, preferring what is ahead', () => {
    const entries = [entry('Read', at(8), 30), entry('Pin G7', at(10), 60), entry('Read', at(20), 30), entry('Lab', at(14), 60)];
    assert.equal(entryFor({ title: ' read ' }, entries, {}, at(12)), entries[2]);
    assert.equal(entryFor({ title: 'Read' }, entries, {}, at(23)), entries[2]);
    assert.equal(entryFor({ title: 'Write report', taskId: 't1' }, entries, { Lab: 't1' }, at(12)), entries[3]);
    assert.equal(entryFor({ title: '' }, entries, {}, at(12)), null);
    assert.equal(entryFor({ title: 'Swim' }, entries, {}, at(12)), null);
});

test('whole hours drop their minutes', () => {
    assert.match(shortTime(at(10)), /^10(\s?AM|:00)$/);
    assert.match(shortTime(at(19, 30)), /30/);
});

test('durations and due dates read naturally', () => {
    assert.deepEqual([32, 60, 65, 240].map(spellMinutes), ['32 min', '1h', '1h 5m', '4h']);
    assert.equal(dueDistance('2026-12-21', '2026-12-22'), '1 day late');
    assert.equal(dueDistance('2026-11-30', '2026-12-22'), '22 days late');
    assert.equal(dueDistance('2026-12-22', '2026-12-22'), 'Due today');
    assert.equal(dueDistance('2027-01-01', '2026-12-22'), 'Due in 10 days');
});
