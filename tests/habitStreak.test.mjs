import test from 'node:test';
import assert from 'node:assert/strict';

import { calculateHabitStreak, getHabitLogKey } from '../src/context/habitContextUtils.js';

const daily = { id: 'read', frequency: 'daily' };
const daysAgo = (count) => {
    const date = new Date();
    date.setDate(date.getDate() - count);
    return date;
};
const logsFor = (habit, days) => Object.fromEntries(days.map((day) => [getHabitLogKey(habit.id, daysAgo(day)), { completed: true }]));

test('a streak survives the misses that came before it', () => {
    assert.deepEqual(calculateHabitStreak(daily, logsFor(daily, [0, 1, 2, 5, 6, 7, 8])), { current: 3, best: 4 });
});

test('today still being open does not break the streak', () => {
    assert.equal(calculateHabitStreak(daily, logsFor(daily, [1, 2])).current, 2);
});

test('a miss yesterday ends it', () => {
    assert.deepEqual(calculateHabitStreak(daily, logsFor(daily, [2, 3, 4])), { current: 0, best: 3 });
    assert.equal(calculateHabitStreak(daily, logsFor(daily, [0, 2, 3])).current, 1);
});

test('days a habit is not planned for are skipped', () => {
    const weekday = daysAgo(1).getDay();
    const weekly = { id: 'review', frequency: 'custom', schedule_days: [weekday] };
    assert.equal(calculateHabitStreak(weekly, logsFor(weekly, [1, 8, 15])).current, 3);
});
