import { SCHEDULE_ENERGY, UNRATED_ENERGY_COLOR, scheduleEnergyOf } from './scheduleEnergy.js';

// A day plan holds what the user commits to for one day: the three most
// important tasks (each with a time estimate) and two things to focus on
// ("Social detox", "Eat fewer snacks"), each checked off at night if it was
// kept. It can be written the evening before.

export const TOP_TASK_COUNT = 3;
export const FOCUS_COUNT = 2;
export const ESTIMATE_OPTIONS = [15, 30, 45, 60, 90, 120, 150, 180, 240];

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TITLE = 200;
const MAX_FOCUS = 160;
const MAX_STEP = 160;
export const MAX_SUBTASKS = 8;

const cleanMinutes = (value) => {
    const minutes = Math.round(Number(value) || 0);
    return minutes > 0 ? Math.min(minutes, 24 * 60) : 0;
};

const normalizeSubtask = (step, index) => ({
    id: typeof step?.id === 'string' && step.id ? step.id : `step-${index + 1}`,
    title: String(step?.title || '').slice(0, MAX_STEP),
    done: step?.done === true,
});

const hasText = (item) => Boolean(item.title.trim());

// A priority can be split into steps. Once it has any written steps it is
// done exactly when all of them are, so the two can never disagree.
// `undoSteps` remembers which steps were checked just before the task was
// completed, so undoing puts them back instead of clearing everything.
const normalizeTask = (task, index) => {
    const title = String(task?.title || '').slice(0, MAX_TITLE);
    const subtasks = (Array.isArray(task?.subtasks) ? task.subtasks : [])
        .slice(0, MAX_SUBTASKS)
        .map(normalizeSubtask);
    const steps = subtasks.filter(hasText);
    const done = Boolean(title.trim()) && (steps.length ? steps.every((step) => step.done) : task?.done === true);
    return {
        id: typeof task?.id === 'string' && task.id ? task.id : `slot-${index + 1}`,
        title,
        ...(task?.taskId != null ? { taskId: task.taskId } : {}),
        minutes: cleanMinutes(task?.minutes),
        done,
        subtasks,
        undoSteps: done && Array.isArray(task?.undoSteps) ? task.undoSteps.filter((id) => typeof id === 'string') : null,
    };
};

// Older rows stored focus items as plain strings.
const normalizeFocus = (item) => {
    const text = String((typeof item === 'string' ? item : item?.text) || '').slice(0, MAX_FOCUS);
    return { text, kept: Boolean(text.trim()) && item?.kept === true };
};

// Always exactly three task slots and two focus slots, so the UI can render
// fixed rows and saves can replace one slot without shifting the others.
export const normalizeDayPlan = (raw = {}) => {
    const day = DATE_KEY.test(raw.day || '') ? raw.day : '';
    const tasks = Array.isArray(raw.topTasks ?? raw.top_tasks) ? (raw.topTasks ?? raw.top_tasks) : [];
    const focus = Array.isArray(raw.focus) ? raw.focus : [];
    return {
        id: raw.id ?? null,
        day,
        topTasks: Array.from({ length: TOP_TASK_COUNT }, (_, index) => normalizeTask(tasks[index], index)),
        focus: Array.from({ length: FOCUS_COUNT }, (_, index) => normalizeFocus(focus[index])),
    };
};

export const emptyDayPlan = (day) => normalizeDayPlan({ day });

export const isDayPlanEmpty = (plan) => {
    const normalized = normalizeDayPlan(plan);
    return normalized.topTasks.every((task) => !task.title.trim() && !task.minutes && !task.done && !task.subtasks.some(hasText))
        && normalized.focus.every((item) => !item.text.trim());
};

export const updateTopTask = (plan, index, changes) => {
    const normalized = normalizeDayPlan(plan);
    const topTasks = normalized.topTasks.map((task, slot) => (
        slot === index ? normalizeTask({ ...task, ...changes, id: task.id }, slot) : task
    ));
    return { ...normalized, topTasks };
};

const taskAt = (plan, index) => normalizeDayPlan(plan).topTasks[index];

// Mark done checks every step; undo restores the steps checked before.
export const setTopTaskDone = (plan, index, done) => {
    const task = taskAt(plan, index);
    if (!task || !task.title.trim()) return normalizeDayPlan(plan);
    if (done) {
        return updateTopTask(plan, index, {
            done: true,
            subtasks: task.subtasks.map((step) => (hasText(step) ? { ...step, done: true } : step)),
            undoSteps: task.subtasks.filter((step) => step.done).map((step) => step.id),
        });
    }
    const before = new Set(task.undoSteps || []);
    let subtasks = task.subtasks.map((step) => ({ ...step, done: before.has(step.id) }));
    const steps = subtasks.filter(hasText);
    // If the remembered state was "all checked", undo would do nothing.
    if (steps.length && steps.every((step) => step.done)) subtasks = subtasks.map((step) => ({ ...step, done: false }));
    return updateTopTask(plan, index, { done: false, subtasks, undoSteps: null });
};

export const toggleSubtask = (plan, index, stepId) => {
    const task = taskAt(plan, index);
    if (!task) return normalizeDayPlan(plan);
    const subtasks = task.subtasks.map((step) => (step.id === stepId ? { ...step, done: !step.done } : step));
    const steps = subtasks.filter(hasText);
    const completes = !task.done && steps.length > 0 && steps.every((step) => step.done);
    return updateTopTask(plan, index, {
        subtasks,
        // Checking the last step finishes the task; undoing unchecks just that step.
        undoSteps: completes ? subtasks.filter((step) => step.done && step.id !== stepId).map((step) => step.id) : null,
    });
};

export const addSubtask = (plan, index, { id, after = null } = {}) => {
    const task = taskAt(plan, index);
    if (!task || task.subtasks.length >= MAX_SUBTASKS) return normalizeDayPlan(plan);
    const step = { id: id || `step-${Date.now().toString(36)}`, title: '', done: false };
    const at = after ? task.subtasks.findIndex((item) => item.id === after) + 1 : task.subtasks.length;
    const subtasks = [...task.subtasks];
    subtasks.splice(at > 0 ? at : subtasks.length, 0, step);
    return updateTopTask(plan, index, { subtasks, undoSteps: task.undoSteps });
};

export const renameSubtask = (plan, index, stepId, title) => {
    const task = taskAt(plan, index);
    if (!task) return normalizeDayPlan(plan);
    const subtasks = task.subtasks.map((step) => (step.id === stepId ? { ...step, title } : step));
    return updateTopTask(plan, index, { subtasks, undoSteps: task.undoSteps });
};

export const removeSubtask = (plan, index, stepId) => {
    const task = taskAt(plan, index);
    const removed = task?.subtasks.find((step) => step.id === stepId);
    if (!removed) return normalizeDayPlan(plan);
    return updateTopTask(plan, index, {
        subtasks: task.subtasks.filter((step) => step.id !== stepId),
        // Dropping a blank row changes nothing worth forgetting.
        undoSteps: hasText(removed) ? null : task.undoSteps,
    });
};

export const updateFocus = (plan, index, changes) => {
    const normalized = normalizeDayPlan(plan);
    return {
        ...normalized,
        focus: normalized.focus.map((item, slot) => (slot === index ? normalizeFocus({ ...item, ...changes }) : item)),
    };
};

export const plannedMinutes = (plan) => normalizeDayPlan(plan).topTasks
    .filter((task) => task.title.trim())
    .reduce((total, task) => total + task.minutes, 0);

export const formatEstimate = (minutes) => {
    const total = cleanMinutes(minutes);
    if (!total) return '';
    if (total < 60) return `${total}m`;
    const hours = Math.floor(total / 60);
    const rest = total % 60;
    return rest ? `${hours}h ${rest}m` : `${hours}h`;
};

const ENERGY_ORDER = [...SCHEDULE_ENERGY.map((level) => level.id), 'unrated'];

// Blocks for the energy ribbon: one per schedule entry, sized by its length,
// in the order they happen, so the ribbon reads like the day itself.
export const buildEnergyBlocks = (entries = []) => entries
    .map((entry) => {
        const minutes = Math.max(1, Math.round((entry.end - entry.start) / 60000) || 0);
        const level = scheduleEnergyOf(entry.item?.color);
        return {
            key: entry.item?.id ? `${entry.item.id}-${entry.start.getTime()}` : `${entry.start.getTime()}-${entry.item?.title || ''}`,
            title: entry.item?.title || 'Untitled',
            minutes,
            energy: level?.id || 'unrated',
            label: level?.label || 'Not rated',
            color: level?.color || UNRATED_ENERGY_COLOR,
            start: entry.start,
        };
    })
    .filter((block) => Number.isFinite(block.minutes))
    .sort((left, right) => left.start - right.start);

// Minutes per energy level, for the ribbon's accessible description.
export const summarizeEnergy = (blocks = []) => ENERGY_ORDER
    .map((energy) => {
        const matching = blocks.filter((block) => block.energy === energy);
        return {
            energy,
            label: matching[0]?.label || (energy === 'unrated' ? 'Not rated' : SCHEDULE_ENERGY.find((level) => level.id === energy)?.label),
            count: matching.length,
            minutes: matching.reduce((total, block) => total + block.minutes, 0),
        };
    })
    .filter((group) => group.count > 0);
