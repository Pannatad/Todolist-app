const priorityOrder = { High: 3, Medium: 2, Low: 1 };

const DEFAULT_COLUMNS = [
    { id: 'c-1', title: 'Work tree 1' }
];

const getPhaseColumns = (project, phaseId) => {
    const phase = project.phases?.find((item) => item.id === phaseId);
    const columns = phase?.columns || DEFAULT_COLUMNS;

    return Array.isArray(columns) && columns.length > 0 ? columns : DEFAULT_COLUMNS;
};

const getDoneColumn = (project, phaseId) => (
    getPhaseColumns(project, phaseId).find((column) => column.id === 'c-4' || column.title?.toLowerCase() === 'done')
);

const isTaskDone = (task, project) => {
    if (task.completed === true) return true;
    // Older projects keep one "Done" column for the whole project.
    const doneColumn = getDoneColumn(project, task.phaseId)
        || project.columns?.find((column) => column.id === 'c-4' || column.title?.toLowerCase() === 'done');
    return Boolean(doneColumn && task.columnId === doneColumn.id);
};

const getSortedPhases = (project) => (
    [...(project.phases || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
);

const getPhaseTasks = (project, phaseId) => (
    (project.tasks || []).filter((task) => task.phaseId === phaseId)
);

export {
    DEFAULT_COLUMNS,
    getDoneColumn,
    getPhaseColumns,
    getPhaseTasks,
    getSortedPhases,
    isTaskDone,
    priorityOrder,
};
