const formatStudyTime = (minutes) => {
    if (!minutes) return '0h';
    if (minutes < 60) return `${minutes}m`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

const getLastStudiedLabel = (lastStudiedAt) => {
    if (!lastStudiedAt) return 'Not studied yet';

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const studiedDate = new Date(lastStudiedAt);
    const studiedDay = new Date(studiedDate);
    studiedDay.setHours(0, 0, 0, 0);

    const dayDiff = Math.round((startOfToday - studiedDay) / 86400000);
    if (dayDiff === 0) return 'Studied today';
    if (dayDiff === 1) return 'Studied yesterday';
    if (dayDiff < 7) return `Studied ${dayDiff} days ago`;

    return `Studied ${studiedDate.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
};

const DASHBOARD_SORT_OPTIONS = [
    { value: 'needs_attention', label: 'Needs Attention' },
    { value: 'progress_desc', label: 'Most Complete' },
    { value: 'progress_asc', label: 'Least Complete' },
    { value: 'recent', label: 'Recently Studied' },
    { value: 'studied_desc', label: 'Most Time Studied' },
    { value: 'name', label: 'Name' },
];

const PINNED_PATHS_STORAGE_KEY = 'learning-pinned-path-ids';

/** Days until a path's target date in words, or null without one. */
const describeTarget = (dateKey) => {
    if (!dateKey) return null;
    const [year, month, day] = dateKey.split('-').map(Number);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Math.round((new Date(year, (month || 1) - 1, day || 1) - today) / 86400000);
    if (days < 0) return { text: 'Past its date', late: true };
    if (days === 0) return { text: 'Due today', late: true };
    return { text: days === 1 ? '1 day left' : `${days} days left`, late: false };
};

export { DASHBOARD_SORT_OPTIONS, describeTarget, formatStudyTime, getLastStudiedLabel, PINNED_PATHS_STORAGE_KEY };

