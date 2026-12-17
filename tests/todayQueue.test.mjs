import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attentionQueue, deadlineCountdown, nextOpening } from '../src/utils/todayQueue.js';
import { emptyDayPlan, updateTopTask } from '../src/utils/dayPlan.js';

const at = time => new Date('2026-12-17T' + time);
const tasks = [{ id: 1 }, { id: 2, deadline: '2026-12-17' }, { id: 3, completed: true }];
const events = [{ id: 12, startTime: at('10:00').toISOString(), duration: 37 }];
const links = { events: { 12: 1 }, later: {} };

test('unfinished work returns at the end of its time block and stays below due tasks', () => {
    const queue = now => attentionQueue(tasks, [], events, links, now, now).map(row => row.task.id);
    assert.deepEqual(queue(at('10:36')), [2]);
    assert.deepEqual(queue(at('10:37')), [2, 1]);
});

test('deferring a task and pinning another keeps them out of the current queue', () => {
    const plan = updateTopTask(emptyDayPlan('2026-12-17'), 0, { title: 'Read', taskId: 1 });
    const queue = day => attentionQueue(tasks, plan.topTasks, [], { events: {}, later: { 2: '2026-12-18' } }, day, at('09:00'));
    assert.deepEqual(queue(at('09:00')), []);
    assert.equal(queue(new Date('2026-12-18T09:00'))[0].task.id, 2);
});

test('proposed time skips overlapping events and gaps too short for the task', () => {
    const entries = [{ start: at('10:00'), end: at('11:00') }, { start: at('10:30'), end: at('11:37') }];
    assert.deepEqual(nextOpening(entries, at('09:40'), at('09:40'), 30), at('11:37'));
});

test('countdown changes units at 24 hours and treats date-only deadlines as local end of day', () => {
    const now = at('10:00');
    assert.deepEqual(deadlineCountdown('2026-12-18T10:00', now), { value: 1, unit: 'days' });
    assert.deepEqual(deadlineCountdown('2026-12-18T09:59', now), { value: 23, unit: 'hrs' });
    assert.deepEqual(deadlineCountdown('2026-12-17', now), { value: 13, unit: 'hrs' });
    assert.deepEqual(deadlineCountdown(at('10:30'), now), { value: '<1', unit: 'hrs' });
    assert.deepEqual(deadlineCountdown(now, now), { overdue: true });
    assert.equal(deadlineCountdown(null, now), null);
});
