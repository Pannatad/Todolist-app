import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ListFilter, Search } from 'lucide-react';
import { MenuButton, PageHeader, SegmentedControl, Sheet } from '../ui';
import FocusTimer from './FocusTimer';
import TaskInput from './TaskInput';
import { TaskListRow } from './gardenTaskRows';
import GardenSidebar from './GardenSidebar';
import { useDayPlans } from '../context/DayPlanContext';
import { updateTopTask } from '../utils/dayPlan';
import { getTaskChunkEstimate } from '../utils/taskState';
import { toLocalDateKey } from '../utils/scheduleOccurrences';
import { toast } from '../ui/Toast';
import './tasks.css';

const formatWeekLabel = (weekDays) => {
    const first = weekDays[0];
    const last = weekDays[weekDays.length - 1];
    const firstLabel = first.toLocaleDateString([], { month: 'short', day: 'numeric' });
    const lastLabel = first.getMonth() === last.getMonth()
        ? String(last.getDate())
        : last.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return `${firstLabel} – ${lastLabel}`;
};

const localKey = (day) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;

const SORT_OPTIONS = [
    { id: 'deadline', label: 'Due Date' },
    { id: 'chunkTime', label: 'Estimate' },
    { id: 'newest', label: 'Newest' },
];

const GardenContent = ({ view }) => {
    const [query, setQuery] = useState('');
    const [completedOpen, setCompletedOpen] = useState(false);
    const { completedTasks, existingSubjects, focusTask, handleSelectTask, isCurrentWeek, moveWeek, onAddTask, onCompleteTask, onDeleteTask, onRequestAIHelp, onRestoreTask, onUpdateTask, overdueTasks, selectedSubject, selectedTask, selectedTaskId, setFocusTask, setSelectedSubject, setSortBy, setTaskView, showCurrentWeek, showRelativeDue, sortedTasks, sortBy, taskView, tasksByDay, toggleDueMode, uniqueSubjects, unscheduledTasks, weekDays, weekTaskCount } = view;

    const filterSections = [
        {
            title: 'Category',
            items: [
                { id: 'all', label: 'All Categories', checked: selectedSubject === 'all', onSelect: () => setSelectedSubject('all') },
                ...uniqueSubjects.map((subject) => ({
                    id: subject,
                    label: subject,
                    checked: selectedSubject === subject,
                    onSelect: () => setSelectedSubject(subject),
                })),
            ],
        },
        ...(taskView === 'list' ? [{
            title: 'Sort By',
            items: SORT_OPTIONS.map((option) => ({
                id: option.id,
                label: option.label,
                checked: sortBy === option.id,
                onSelect: () => setSortBy(option.id),
            })),
        }, {
            title: 'Show Due As',
            items: [
                { id: 'date', label: 'Date', checked: !showRelativeDue, onSelect: () => showRelativeDue && toggleDueMode() },
                { id: 'relative', label: 'Time Left', checked: showRelativeDue, onSelect: () => !showRelativeDue && toggleDueMode() },
            ],
        }] : []),
    ];

    const [collapsed, setCollapsed] = useState({});
    const [recent, setRecent] = useState(null);
    const { getPlan, updatePlan } = useDayPlans();
    const [today, setToday] = useState(() => new Date());
    useEffect(() => {
        const refresh = () => setToday(new Date());
        const timer = window.setInterval(refresh, 60000);
        window.addEventListener('focus', refresh);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
        };
    }, []);
    const todayKey = localKey(today);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const tomorrowKey = localKey(tomorrow);
    const priorities = getPlan(todayKey).topTasks;
    const pin = task => {
        const index = priorities.findIndex(slot => !slot.title.trim() && !slot.subtasks.length);
        if (index < 0) {
            toast('Your Top 3 is full. Edit priorities in Today to make room.');
            return;
        }
        updatePlan(todayKey, plan => updateTopTask(plan, index, {
            taskId: task.id, title: task.title, minutes: getTaskChunkEstimate(task) || task.estimatedTime || 0,
        }));
        toast('Added to today’s Top 3.');
    };

    const groupFor = task => {
        if (sortBy !== 'deadline') return 'Open tasks';
        const day = toLocalDateKey(task.deadline);
        if (!day) return 'Inbox';
        if (day < todayKey) return 'Overdue';
        if (day === todayKey) return 'Today';
        return day === tomorrowKey ? 'Tomorrow' : 'Upcoming';
    };

    const capture = async data => {
        const created = await onAddTask(data);
        if (!created) return null;
        setRecent(created.id);
        setCollapsed(current => ({ ...current, [groupFor(created)]: false }));
        if (selectedSubject !== 'all' && created.subject !== selectedSubject) setSelectedSubject('all');
        setQuery('');
        toast(`Added “${created.title}”`, { action: { label: 'Edit', onClick: () => handleSelectTask(created.id) } });
        return created;
    };

    const rowProps = {
        now: today,
        onComplete: onCompleteTask,
        onPin: pin,
        onDelete: onDeleteTask,
        onRequestAIHelp,
        onRestore: onRestoreTask,
        onSelect: handleSelectTask,
        onStartFocus: setFocusTask,
    };

    const renderGroup = (tasks, dueMode, extraClass = '') => (
        <div className={`ui-group task-list ${extraClass}`.trim()}>
            {tasks.map((task) => (
                <TaskListRow key={task.id} task={task} pinned={priorities.some(slot => slot.taskId === task.id)} isSelected={String(selectedTaskId) === String(task.id)} dueMode={dueMode} {...rowProps} />
            ))}
        </div>
    );

    const term = taskView === 'list' ? query.trim().toLocaleLowerCase() : '';
    const matchesSearch = task => [task.title, task.subject, task.description]
        .some(value => String(value || '').toLocaleLowerCase().includes(term));
    const visibleCompleted = completedTasks.filter(matchesSearch);
    const visibleTasks = sortedTasks.filter(matchesSearch);
    const groups = new Map();
    for (const task of visibleTasks) {
        const label = groupFor(task);
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(task);
    }

    const section = label => {
        const items = groups.get(label);
        if (!items) return null;
        const open = term || !collapsed[label];
        const rows = label === 'Inbox' ? [...items].sort((a, b) =>
            Number(b.id === recent) - Number(a.id === recent) ||
            String(b.created_at || '').localeCompare(String(a.created_at || ''))) : items;
        return (
            <section key={label} className="task-section" data-group={label}>
                <h2>
                    <button type="button" aria-expanded={Boolean(open)} disabled={Boolean(term)}
                        onClick={() => setCollapsed(current => ({ ...current, [label]: !current[label] }))}>
                        {label} <span>{items.length}</span><ChevronDown size={16} aria-hidden="true" />
                    </button>
                </h2>
                {open && renderGroup(rows, showRelativeDue ? 'relative' : ['Today', 'Tomorrow'].includes(label) ? 'time' : 'date')}
            </section>
        );
    };

    const completed = visibleCompleted.length > 0 && (
        <div className="completed-disclosure">
            <button type="button" className="ui-text-button" onClick={() => setCompletedOpen((open) => !open)} aria-expanded={completedOpen}>
                {completedOpen ? 'Hide Completed' : `Show Completed (${visibleCompleted.length})`}
            </button>
            {completedOpen && (
                <div className="ui-group task-list">
                    {visibleCompleted.map((task) => <TaskListRow key={task.id} task={task} isCompleted dueMode="date" {...rowProps} />)}
                </div>
            )}
        </div>
    );

    const list = <>
        <div className={`task-columns${groups.has('Inbox') && groups.size > 1 ? ' has-inbox' : ''}`}>
            <div>{['Today', 'Overdue', 'Tomorrow', 'Upcoming', 'Open tasks'].map(section)}</div>
            {section('Inbox')}
        </div>
        {!visibleTasks.length && <div className="task-empty">
            <strong>{term ? 'No open tasks match your search' : selectedSubject === 'all' ? 'No open tasks' : 'No open tasks in this category'}</strong>
            {term ? <button className="ui-text-button" onClick={() => setQuery('')}>Clear search</button> : <span>Add a task above to get started.</span>}
        </div>}
        {completed}
    </>;

    const agenda = <>
        <div className="task-week-nav" aria-label="Week navigation">
            <h2 className="task-week-nav__range">{formatWeekLabel(weekDays)}</h2>
            <div className="task-week-nav__actions">
                {!isCurrentWeek && <button type="button" className="ui-text-button" onClick={showCurrentWeek}>Today</button>}
                <button type="button" className="ui-round-button" onClick={() => moveWeek(-1)} aria-label="Previous week"><ChevronLeft size={19} strokeWidth={2.3} aria-hidden="true" /></button>
                <button type="button" className="ui-round-button" onClick={() => moveWeek(1)} aria-label="Next week"><ChevronRight size={19} strokeWidth={2.3} aria-hidden="true" /></button>
            </div>
        </div>
        {overdueTasks.length > 0 && (
            <section className="task-day" aria-labelledby="task-day-overdue">
                <div className="ui-section-title task-day__title is-overdue">
                    <h2 id="task-day-overdue">Overdue</h2>
                    <span>{overdueTasks.length}</span>
                </div>
                {renderGroup(overdueTasks, 'date')}
            </section>
        )}
        {weekTaskCount === 0 && overdueTasks.length === 0 && (
            <div className="ui-group task-empty"><strong>Nothing due this week</strong><span>Tasks with a date in this week show up here.</span></div>
        )}
        {weekDays.map((day) => {
            const key = localKey(day);
            const dayTasks = tasksByDay[key] || [];
            if (dayTasks.length === 0) return null;
            const isToday = day.toDateString() === today.toDateString();
            const tomorrow = new Date(today);
            tomorrow.setDate(today.getDate() + 1);
            const relative = isToday ? 'Today' : day.toDateString() === tomorrow.toDateString() ? 'Tomorrow' : null;
            return (
                <section key={key} className="task-day" aria-labelledby={`task-day-${key}`}>
                    <div className={`ui-section-title task-day__title${isToday ? ' is-today' : ''}`}>
                        <h2 id={`task-day-${key}`}>
                            {relative && <span className="task-day__relative">{relative}</span>}
                            {`${day.toLocaleDateString([], { weekday: 'long' })}, ${day.toLocaleDateString([], { month: 'short', day: 'numeric' })}`}
                        </h2>
                        <span>{dayTasks.length}</span>
                    </div>
                    {renderGroup(dayTasks, 'time')}
                </section>
            );
        })}
        {unscheduledTasks.length > 0 && (
            <section className="task-day" aria-labelledby="task-unscheduled-title">
                <div className="ui-section-title task-day__title">
                    <h2 id="task-unscheduled-title">No Date</h2>
                    <span>{unscheduledTasks.length}</span>
                </div>
                {renderGroup(unscheduledTasks, 'date')}
            </section>
        )}
        {isCurrentWeek && completed}
    </>;

    return <div className="task-workbench">
        <PageHeader
            title="Tasks"
            actions={<MenuButton icon={ListFilter} label="Filter tasks" sections={filterSections} active={selectedSubject !== 'all'} />}
        />
        <TaskInput onAdd={capture} existingSubjects={existingSubjects} />
        <div className="task-toolbar">
            <SegmentedControl ariaLabel="Task view" value={taskView} onChange={setTaskView}
                className="task-view-segments" items={[{ id: 'list', label: 'List' }, { id: 'week', label: 'Week' }]} />
            {taskView === 'list' && <label className="task-search">
                <Search size={16} aria-hidden="true" />
                <input type="search" aria-label="Search tasks" placeholder="Search tasks" value={query} onChange={event => setQuery(event.target.value)} />
            </label>}
        </div>
        {selectedSubject !== 'all' && <button className="ui-text-button" onClick={() => setSelectedSubject('all')} aria-label={`Clear category filter: ${selectedSubject}`}>{selectedSubject} ×</button>}
        <div className="task-layout">
            <main id={taskView === 'week' ? 'task-week-view' : 'task-list-view'}>{taskView === 'week' ? agenda : list}</main>
        </div>
        <Sheet open={Boolean(selectedTask)} onClose={view.clearSelectedTask} title="Details">{selectedTask && <GardenSidebar view={view} />}</Sheet>
        <Sheet open={Boolean(focusTask)} onClose={() => setFocusTask(null)} title="Focus">
            {focusTask && <FocusTimer task={focusTask} onComplete={(minutes) => { const sessions = Array.isArray(focusTask.focus_sessions) ? focusTask.focus_sessions : []; onUpdateTask(focusTask.id, { focus_sessions: [...sessions, { minutes, endedAt: new Date().toISOString() }] }); setFocusTask(null); }} />}
        </Sheet>
    </div>;
};

export default GardenContent;
