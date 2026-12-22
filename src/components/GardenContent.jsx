import { useEffect, useState } from 'react';
import { ChevronDown, ListFilter, Search, X } from 'lucide-react';
import { MenuButton, PageHeader, SegmentedControl, Sheet, WeekNav } from '../ui';
import FocusTimer from './FocusTimer';
import TaskInput from './TaskInput';
import TaskWeek from './TaskWeek';
import { TaskListRow } from './gardenTaskRows';
import GardenSidebar from './GardenSidebar';
import { useDayPlans } from '../context/DayPlanContext';
import { updateTopTask } from '../utils/dayPlan';
import { getTaskChunkEstimate } from '../utils/taskState';
import { toLocalDateKey } from '../utils/scheduleOccurrences';
import { formatWeekRange } from '../utils/weekRange';
import { toast } from '../ui/Toast';
import { describeDue } from './taskDueFormat';
import './tasks.css';

const SORT_OPTIONS = [
    { id: 'deadline', label: 'Due Date' },
    { id: 'chunkTime', label: 'Estimate' },
    { id: 'newest', label: 'Newest' },
];

const GardenContent = ({ view }) => {
    const [query, setQuery] = useState('');
    const [completedOpen, setCompletedOpen] = useState(false);
    const { activeTasks, completedTasks, existingSubjects, focusTask, handleSelectTask, isCurrentWeek, moveWeek, onAddTask, onCompleteTask, onDeleteTask, onRequestAIHelp, onRestoreTask, onUpdateTask, overdueTasks, selectedSubject, selectedTask, setFocusTask, setSelectedSubject, setSortBy, setTaskView, showCurrentWeek, showRelativeDue, sortedTasks, sortBy, taskView, tasksByDay, toggleDueMode, uniqueSubjects, unscheduledTasks, weekDays } = view;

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
    const todayKey = toLocalDateKey(today);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const tomorrowKey = toLocalDateKey(tomorrow);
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

    const renderRows = (tasks, dueMode, isCompleted = false) => (
        <div className="task-rows">
            {tasks.map((task) => (
                <TaskListRow key={task.id} task={task} isCompleted={isCompleted} dueMode={dueMode}
                    pinned={priorities.some(slot => slot.taskId === task.id)} {...rowProps} />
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
            <section key={label} className="task-section">
                <h2 className="task-section__title">
                    <button type="button" aria-expanded={Boolean(open)} disabled={Boolean(term)}
                        onClick={() => setCollapsed(current => ({ ...current, [label]: !current[label] }))}>
                        {label} <span>{items.length}</span><ChevronDown size={16} aria-hidden="true" />
                    </button>
                </h2>
                {open && (
                    <div className="check-band on-band">
                        {renderRows(rows, showRelativeDue ? 'relative' : ['Today', 'Tomorrow'].includes(label) ? 'time' : 'date')}
                    </div>
                )}
            </section>
        );
    };

    const completed = visibleCompleted.length > 0 && (
        <section className="task-section task-completed">
            <h2 className="task-section__title">
                <button type="button" aria-expanded={completedOpen} onClick={() => setCompletedOpen((open) => !open)}>
                    Completed <span>{visibleCompleted.length}</span><ChevronDown size={16} aria-hidden="true" />
                </button>
            </h2>
            {completedOpen && <div className="check-band on-band">{renderRows(visibleCompleted, 'date', true)}</div>}
        </section>
    );

    const list = <>
        <div className={`task-columns${groups.has('Inbox') && groups.size > 1 ? ' has-inbox' : ''}`}>
            <div>{['Today', 'Overdue', 'Tomorrow', 'Upcoming', 'Open tasks'].map(section)}</div>
            {groups.has('Inbox') && <div>{section('Inbox')}</div>}
        </div>
        {!visibleTasks.length && <div className="task-empty">
            <strong>{term ? 'No open tasks match your search' : selectedSubject === 'all' ? 'No open tasks' : 'No open tasks in this category'}</strong>
            {term ? <button type="button" className="ui-text-button" onClick={() => setQuery('')}>Clear search</button> : <span>Add a task above to get started.</span>}
        </div>}
        {completed}
    </>;

    const late = activeTasks.filter(task => describeDue(task.deadline, { now: today })?.isLate).length;
    const dueToday = activeTasks.filter(task => toLocalDateKey(task.deadline) === todayKey).length;
    const summary = !activeTasks.length ? 'Nothing open' : [
        `${activeTasks.length} open`,
        dueToday > 0 && `${dueToday} due today`,
        late > 0 && `${late} late`,
    ].filter(Boolean).join(', ');

    return <div className="task-workbench">
        <PageHeader
            title="Tasks"
            subtitle={summary}
            actions={<MenuButton icon={ListFilter} label="Filter tasks" sections={filterSections} active={selectedSubject !== 'all'} />}
        />
        <TaskInput onAdd={capture} existingSubjects={existingSubjects} />
        <div className="page-bar task-toolbar">
            <SegmentedControl ariaLabel="Task view" value={taskView} onChange={setTaskView}
                className="page-segments" items={[{ id: 'list', label: 'List' }, { id: 'week', label: 'Week' }]} />
            {taskView === 'list' ? (
                <label className="pill-search">
                    <Search size={16} aria-hidden="true" />
                    <input type="search" aria-label="Search tasks" placeholder="Search tasks" value={query} onChange={event => setQuery(event.target.value)} />
                </label>
            ) : (
                <WeekNav label={formatWeekRange(weekDays, today)} onMove={moveWeek} onToday={isCurrentWeek ? null : showCurrentWeek} />
            )}
        </div>
        {selectedSubject !== 'all' && (
            <button type="button" className="task-filter" onClick={() => setSelectedSubject('all')} aria-label={`Clear category filter: ${selectedSubject}`}>
                {selectedSubject}<X size={14} strokeWidth={2.4} aria-hidden="true" />
            </button>
        )}
        <main id={taskView === 'week' ? 'task-week-view' : 'task-list-view'}>
            {taskView === 'week' ? <>
                <TaskWeek weekDays={weekDays} tasksByDay={tasksByDay} overdueTasks={overdueTasks} unscheduledTasks={unscheduledTasks} today={today} renderRows={renderRows} />
                {isCurrentWeek && completed}
            </> : list}
        </main>
        <Sheet open={Boolean(selectedTask)} onClose={view.clearSelectedTask} title="Details">{selectedTask && <GardenSidebar view={view} />}</Sheet>
        <Sheet open={Boolean(focusTask)} onClose={() => setFocusTask(null)} title="Focus">
            {focusTask && <FocusTimer task={focusTask} onComplete={(minutes) => { const sessions = Array.isArray(focusTask.focus_sessions) ? focusTask.focus_sessions : []; onUpdateTask(focusTask.id, { focus_sessions: [...sessions, { minutes, endedAt: new Date().toISOString() }] }); setFocusTask(null); }} />}
        </Sheet>
    </div>;
};

export default GardenContent;
