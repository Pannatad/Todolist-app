import { getPhaseTasks, getSortedPhases, isTaskDone } from './projectDetailUtils';

// The categories people pick from, each with its own soft hue.
const CATEGORY_TONES = {
    'Work Projects': 'blue',
    'Personal Growth': 'emerald',
    'Side Hustles': 'amber',
    Learning: 'purple',
    General: 'indigo'
};

const CATEGORIES = Object.keys(CATEGORY_TONES);

const getProjectTone = (project) => CATEGORY_TONES[project.category] || CATEGORY_TONES.General;

const EMPTY_MANUAL_PROJECT = {
    title: '',
    category: 'General',
    vision: '',
    notes: '',
    deadline: ''
};

const DEFAULT_COLUMNS = [
    { id: 'c-1', title: 'Work tree 1' }
];

const DEFAULT_PHASES = [
    { id: 'phase-1', name: 'Stage 1', color: 'indigo', order: 0, deadline: null }
];

const getProjectStats = (project) => {
    const tasks = project.tasks || [];
    const completed = tasks.filter((task) => isTaskDone(task, project)).length;
    const total = tasks.length;
    const remaining = Math.max(total - completed, 0);
    const progress = total > 0 ? Math.round((completed / total) * 100) : project.progress || 0;

    return { total, completed, remaining, progress };
};

const getProjectDeadline = (project) => {
    if (project.deadline) return project.deadline;

    const phaseDeadlines = getSortedPhases(project)
        .map((phase) => phase.deadline)
        .filter(Boolean);

    return phaseDeadlines.at(-1) || null;
};

const getPhaseStats = (project, phase) => {
    const tasks = getPhaseTasks(project, phase.id);
    const completed = tasks.filter((task) => isTaskDone(task, project)).length;
    const progress = tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;

    return {
        tasks,
        completed,
        remaining: Math.max(tasks.length - completed, 0),
        progress
    };
};

const getDaysUntil = (dateString) => {
    if (!dateString) return null;
    const target = new Date(dateString);
    if (Number.isNaN(target.getTime())) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    target.setHours(0, 0, 0, 0);

    return Math.ceil((target - today) / 86400000);
};

/** A deadline in words, or an empty string without one. */
const formatDeadlineStatus = (dateString) => {
    const days = getDaysUntil(dateString);
    if (days === null) return '';
    if (days < 0) return `${-days} day${days === -1 ? '' : 's'} late`;
    if (days === 0) return 'Due today';
    if (days === 1) return 'Due tomorrow';
    return `${days} days left`;
};

/** A project's stages in order, ready for the stage band. */
const getStageSummaries = (project) => getSortedPhases(project).map((phase) => {
    const { tasks, completed } = getPhaseStats(project, phase);
    const finished = project.status === 'completed' || (tasks.length > 0 && completed === tasks.length);
    return {
        id: phase.id,
        name: phase.name,
        done: completed,
        total: tasks.length,
        note: finished ? '' : formatDeadlineStatus(phase.deadline),
        late: !finished && getDaysUntil(phase.deadline) < 0,
    };
});

const buildProjectPayload = (formData) => {
    const phases = DEFAULT_PHASES.map((phase, index, allPhases) => ({
        ...phase,
        deadline: formData.deadline && index === allPhases.length - 1 ? formData.deadline : phase.deadline
    }));

    return {
        title: formData.title.trim(),
        description: formData.vision.trim(),
        vision: formData.vision.trim(),
        notes: formData.notes.trim(),
        deadline: formData.deadline || null,
        category: formData.category,
        status: 'active',
        progress: 0,
        isAIGenerated: false,
        phases,
        columns: DEFAULT_COLUMNS,
        tasks: []
    };
};

export {
    CATEGORIES,
    EMPTY_MANUAL_PROJECT,
    buildProjectPayload,
    getSortedPhases,
    getProjectStats,
    getProjectDeadline,
    getPhaseStats,
    getDaysUntil,
    getProjectTone,
    getStageSummaries,
    formatDeadlineStatus,
    isTaskDone,
};

