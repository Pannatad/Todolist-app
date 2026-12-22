import test from 'node:test';
import assert from 'node:assert/strict';

import { navStatus } from '../src/shell/navStatus.js';

const now = new Date(2026, 11, 22, 9, 30);
const at = (hours, minutes = 0, day = 22) => new Date(2026, 11, day, hours, minutes).toISOString();
const event = (title, hours, minutes = 0, day = 22) => ({ id: title, title, startTime: at(hours, minutes, day), duration: 60 });
const task = (deadline, extra = {}) => ({ id: deadline, title: 'Task', status: 'growing', deadline, ...extra });

test('plan shows the next event today, not the one running or tomorrow’s', () => {
    const { plan } = navStatus({ scheduleItems: [event('Lab', 13), event('Captain', 9), event('Pin G7', 10)], now });
    assert.match(plan.text, /^10/);
    assert.match(plan.label, /Pin G7/);
    assert.ok(!navStatus({ scheduleItems: [event('Captain', 9), event('Later', 10, 0, 23)], now }).plan);
});

test('tasks counts open work that is due today or late', () => {
    const tasks = [
        task(at(12, 0, 18)), task(at(23, 30)), task(at(12, 0, 25)), task(null),
        task(at(8, 0, 20), { status: 'harvested' }), task(at(7, 0, 20), { archived: true }),
    ];
    assert.equal(navStatus({ tasks, now }).tasks.text, '2');
    assert.equal(navStatus({ tasks, now }).tasks.label, '2 due or late');
});

test('habits reports how much of today is done', () => {
    const habits = [{ completed: true }, { completed: false }, { completed: false }, { completed: true }];
    assert.deepEqual(navStatus({ habits, now }).habits, { progress: 0.5, label: '2 of 4 done today' });
});

test('pages with nothing to report stay silent', () => {
    const { plan, tasks, habits } = navStatus({ now });
    assert.ok(!plan && !tasks && !habits);
});
