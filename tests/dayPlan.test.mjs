import test from 'node:test';
import assert from 'node:assert/strict';
import {
    addSubtask,
    buildEnergyBlocks,
    emptyDayPlan,
    formatEstimate,
    isDayPlanEmpty,
    normalizeDayPlan,
    plannedMinutes,
    removeSubtask,
    renameSubtask,
    setTopTaskDone,
    summarizeEnergy,
    toggleSubtask,
    updateFocus,
    updateTopTask,
} from '../src/utils/dayPlan.js';

const entry = (title, color, startHour, minutes) => {
    const start = new Date(2026, 10, 15, startHour);
    return { item: { id: title, title, color }, start, end: new Date(start.getTime() + minutes * 60000) };
};

test('a day plan always has three task slots and two focus slots', () => {
    const plan = normalizeDayPlan({ day: '2026-11-15', top_tasks: [{ title: 'Essay', minutes: '90' }], focus: ['Social detox'] });
    assert.equal(plan.topTasks.length, 3);
    assert.deepEqual(plan.topTasks[0], { id: 'slot-1', title: 'Essay', minutes: 90, done: false, subtasks: [], undoSteps: null });
    assert.equal(plan.topTasks[2].title, '');
    assert.deepEqual(plan.focus, [{ text: 'Social detox', kept: false }, { text: '', kept: false }]);
    assert.equal(normalizeDayPlan({ day: 'tomorrow' }).day, '');
});

test('editing one slot leaves the others alone', () => {
    let plan = emptyDayPlan('2026-11-16');
    assert.equal(isDayPlanEmpty(plan), true);
    plan = updateTopTask(plan, 1, { title: 'Math set', minutes: 45 });
    plan = updateTopTask(plan, 1, { done: true });
    plan = updateFocus(plan, 1, { text: 'Eat fewer snacks' });
    plan = updateFocus(plan, 1, { kept: true });
    plan = updateFocus(plan, 0, { kept: true });
    assert.deepEqual(plan.topTasks.map((task) => task.title), ['', 'Math set', '']);
    assert.equal(plan.topTasks[1].done, true);
    assert.equal(plan.topTasks[1].minutes, 45);
    // An empty focus can't be kept.
    assert.deepEqual(plan.focus, [{ text: '', kept: false }, { text: 'Eat fewer snacks', kept: true }]);
    assert.deepEqual(normalizeDayPlan({ focus: [{ text: 'Walk', kept: true }] }).focus[0], { text: 'Walk', kept: true });
    assert.equal(isDayPlanEmpty(plan), false);
});

const withSteps = (titles) => {
    let plan = updateTopTask(emptyDayPlan('2026-11-15'), 0, { title: 'Essay' });
    titles.forEach((title, n) => {
        plan = addSubtask(plan, 0, { id: `s${n + 1}` });
        plan = renameSubtask(plan, 0, `s${n + 1}`, title);
    });
    return plan;
};
const checked = (plan) => plan.topTasks[0].subtasks.filter((step) => step.done).map((step) => step.id);

test('checking every step finishes the task, and undo unchecks only the last one', () => {
    let plan = withSteps(['Outline', 'Draft', 'Edit']);
    plan = toggleSubtask(plan, 0, 's1');
    plan = toggleSubtask(plan, 0, 's2');
    assert.equal(plan.topTasks[0].done, false);
    plan = toggleSubtask(plan, 0, 's3');
    assert.equal(plan.topTasks[0].done, true);
    plan = setTopTaskDone(plan, 0, false);
    assert.equal(plan.topTasks[0].done, false);
    assert.deepEqual(checked(plan), ['s1', 's2']);
    // Unchecking a step also reopens the task.
    plan = toggleSubtask(plan, 0, 's3');
    plan = toggleSubtask(plan, 0, 's1');
    assert.equal(plan.topTasks[0].done, false);
});

test('mark done checks every step and undo puts the old checks back', () => {
    let plan = withSteps(['Outline', 'Draft', 'Edit']);
    plan = toggleSubtask(plan, 0, 's2');
    plan = setTopTaskDone(plan, 0, true);
    assert.equal(plan.topTasks[0].done, true);
    assert.deepEqual(checked(plan), ['s1', 's2', 's3']);
    plan = setTopTaskDone(plan, 0, false);
    assert.deepEqual(checked(plan), ['s2']);
    // Steps are inserted after a given step and removed cleanly.
    plan = addSubtask(plan, 0, { id: 'mid', after: 's1' });
    assert.deepEqual(plan.topTasks[0].subtasks.map((step) => step.id), ['s1', 'mid', 's2', 's3']);
    plan = removeSubtask(plan, 0, 'mid');
    assert.equal(plan.topTasks[0].subtasks.length, 3);
    // A task without steps still toggles on its own.
    plan = updateTopTask(plan, 1, { title: 'Gym' });
    plan = setTopTaskDone(plan, 1, true);
    assert.equal(plan.topTasks[1].done, true);
});

test('planned time only counts tasks with a title', () => {
    let plan = updateTopTask(emptyDayPlan('2026-11-15'), 0, { title: 'Essay', minutes: 90 });
    plan = updateTopTask(plan, 2, { minutes: 30 });
    assert.equal(plannedMinutes(plan), 90);
    assert.equal(formatEstimate(90), '1h 30m');
    assert.equal(formatEstimate(45), '45m');
    assert.equal(formatEstimate(0), '');
});

test('energy blocks follow the day in time order', () => {
    const blocks = buildEnergyBlocks([
        entry('Meeting', '#eab308', 9, 60),
        entry('Gym', '#22c55e', 7, 45),
        entry('Admin', '#ef4444', 13, 30),
        entry('Old color', '#3b82f6', 15, 20),
        entry('Reading', '#22c55e', 20, 30),
    ]);
    assert.deepEqual(blocks.map((block) => block.title), ['Gym', 'Meeting', 'Admin', 'Old color', 'Reading']);
    assert.deepEqual(blocks.map((block) => block.minutes), [45, 60, 30, 20, 30]);
    assert.deepEqual(
        summarizeEnergy(blocks).map((group) => [group.energy, group.count, group.minutes]),
        [['fulfilling', 2, 75], ['neutral', 1, 60], ['draining', 1, 30], ['unrated', 1, 20]],
    );
});
