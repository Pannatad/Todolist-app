import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Settings2 } from 'lucide-react';
import { useTask } from '../../context/TaskContext';
import { buildUniBoardViewModel } from '../../utils/uniBoardItems';
import { toast } from '../../ui/Toast';
import { BarButton, PageHeader, SegmentedControl } from '../../ui';
import MagicSchedule from '../magic/MagicSchedule';
import Agenda from './Agenda';
import AgentAdd from './AgentAdd';
import ActionPanel from './ActionPanel';
import ClassScheduleSheet from './ClassScheduleSheet';
import { AGENDA_RANGE_OPTIONS } from './constants';
import DetailsSheet from './DetailsSheet';
import { formatRelativeDay, getItemKind, getUrgency } from './formatters';
import Links from './Links';
import Milestones from './Milestones';
import QuickAdd from './QuickAdd';
import { isClassScheduleItem, withUniversityScheduleDefaults } from './classSchedule';
import './uni-board.css';
import './overview.css';
import Classes from './Classes';
import { useClasses } from './useClasses';

const skeletonSections = [1, 2, 3];

const UniBoard = () => {
  const context = useTask();
  const {
    tasks = [],
    scheduleItems = [],
    addTask,
    updateTask,
    deleteTask,
    completeTask,
    addScheduleItem,
    updateScheduleItem,
    deleteScheduleItem,
    isLoading = false,
    loadError = null,
    refreshData = async () => {},
  } = context;
  const classData = useClasses(isLoading, refreshData);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [selectedItem, setSelectedItem] = useState(null);
  const [actionView, setActionView] = useState('tasks');
  const [agendaRange, setAgendaRange] = useState('14');
  const [agendaKind, setAgendaKind] = useState('all');
  const [view, setView] = useState('overview');
  // The class schedule puts its add and options buttons in the page header.
  const [scheduleActionsSlot, setScheduleActionsSlot] = useState(null);
  const [classSheetOpen, setClassSheetOpen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const now = useMemo(() => new Date(nowTick), [nowTick]);
  const agendaDays = AGENDA_RANGE_OPTIONS.find((option) => option.id === agendaRange)?.days || 14;
  const viewModel = useMemo(() => buildUniBoardViewModel({
    tasks,
    scheduleItems,
    now,
    agendaDays,
    milestoneDays: 120,
  }), [agendaDays, now, scheduleItems, tasks]);
  const agendaGroups = viewModel?.agendaGroups || [];
  const outstandingTasks = viewModel?.outstandingTasks || [];
  const assessments = viewModel?.assessments || [];
  const milestones = viewModel?.milestones || [];
  // Subject names the agent can match against ("linear" → "Linear Algebra").
  const knownSubjects = useMemo(() => {
    const names = new Map();
    const add = (value) => {
      const name = typeof value === 'string' ? value.trim() : '';
      if (name && name !== 'University' && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
    };
    classData.classes.forEach((course) => add(course.name));
    [...tasks, ...scheduleItems]
      .filter((item) => item?.workspace === 'university')
      .forEach((item) => add(item.subject ?? item.category));
    return [...names.values()].slice(0, 40);
  }, [classData.classes, scheduleItems, tasks]);
  const classScheduleItems = useMemo(
    () => scheduleItems.filter(isClassScheduleItem),
    [scheduleItems],
  );

  const addClassScheduleItem = async (item) => {
    const normalized = withUniversityScheduleDefaults(item);
    const className = normalized.category || normalized.subject || 'University';
    const existingClass = classData.classes.find((course) => course.name.trim().toLowerCase() === className.trim().toLowerCase());
    const course = existingClass || await classData.addClass(className);
    return addScheduleItem({ ...normalized, classId: course.id });
  };

  const handleComplete = async (item) => {
    try {
      const result = await completeTask(item.id);
      if (!result) throw new Error('This task is no longer available.');
    } catch (error) {
      toast(error?.message || 'Could not update this task.', { tone: 'error' });
    }
  };

  const handleRetry = async () => {
    try {
      await refreshData();
    } catch (error) {
      toast(error?.message || 'Could not refresh university items.', { tone: 'error' });
    }
  };

  const overdue = outstandingTasks.filter((item) => getUrgency(item.occursAt, now) === 'overdue').length;
  const nextExam = assessments.find((item) => getItemKind(item) === 'exam');
  const summary = [
    overdue > 0 && `${overdue} overdue`,
    nextExam && `next exam ${formatRelativeDay(nextExam.occursAt, now).toLowerCase()}`,
  ].filter(Boolean).join(', ').replace(/^next/, 'Next') || (isLoading ? '' : `${outstandingTasks.length || 'No'} open task${outstandingTasks.length === 1 ? '' : 's'}`);

  return (
    <div className="uni-board">
      <PageHeader
        title="University"
        subtitle={summary}
        actions={view === 'overview' ? (
          <>
            <AgentAdd addTask={addTask} addScheduleItem={addScheduleItem} subjects={knownSubjects} />
            <QuickAdd addTask={addTask} addScheduleItem={addScheduleItem} />
          </>
        ) : view === 'class-schedule' ? (
          <>
            <BarButton icon={Settings2} label="Manage classes" onClick={() => setClassSheetOpen(true)} />
            <span ref={setScheduleActionsSlot} className="nav-bar__slot" />
          </>
        ) : null}
      />

      <SegmentedControl
        className="page-segments"
        items={[
          { id: 'overview', label: 'Overview', controls: 'uni-board-overview' },
          { id: 'classes', label: 'Classes', controls: 'uni-board-classes' },
          { id: 'class-schedule', label: 'Schedule', controls: 'uni-board-class-schedule' },
        ]}
        value={view}
        onChange={setView}
        ariaLabel="University view"
      />

      {loadError && (
        <div className="uni-board-load-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>Some university items could not be loaded.</span>
          <button type="button" onClick={handleRetry}>Retry</button>
        </div>
      )}

      {view === 'overview' ? (
        <div id="uni-board-overview" className="uni-overview" role="tabpanel" aria-label="University overview">
          <Milestones items={milestones} onSelect={setSelectedItem} now={now} />
          <div className="uni-columns">
            <Agenda
              groups={agendaGroups}
              onSelect={setSelectedItem}
              isLoading={isLoading}
              now={now}
              range={agendaRange}
              onRangeChange={setAgendaRange}
              kind={agendaKind}
              onKindChange={setAgendaKind}
            />
            <ActionPanel
              tasks={outstandingTasks}
              assessments={assessments}
              selectedView={actionView}
              onViewChange={setActionView}
              onSelect={setSelectedItem}
              onComplete={handleComplete}
              isLoading={isLoading}
              now={now}
            />
          </div>

          <Links />
        </div>
      ) : view === 'classes' ? (
        <Classes now={now} key={classData.owner} data={classData} tasks={tasks} addTask={addTask} updateTask={updateTask} deleteTask={deleteTask} />
      ) : (
        <section id="uni-board-class-schedule" className="uni-board-class-schedule" role="tabpanel" aria-label="Class schedule">
          <MagicSchedule
            events={classScheduleItems}
            tasks={[]}
            onAddEvent={addClassScheduleItem}
            onUpdateEvent={updateScheduleItem}
            onDeleteEvent={deleteScheduleItem}
            actionsSlot={scheduleActionsSlot}
          />
        </section>
      )}

      {isLoading && (
        <div className="uni-board-visually-hidden" aria-live="polite">
          {skeletonSections.length} university sections loading
        </div>
      )}

      <DetailsSheet
        classes={classData.classes}
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        updateTask={updateTask}
        deleteTask={deleteTask}
        updateScheduleItem={updateScheduleItem}
        deleteScheduleItem={deleteScheduleItem}
      />

      <ClassScheduleSheet
        courses={classData.classes}
        open={classSheetOpen}
        onClose={() => setClassSheetOpen(false)}
        items={classScheduleItems}
        onAdd={addClassScheduleItem}
        onUpdate={updateScheduleItem}
        onDelete={deleteScheduleItem}
        onRenameClass={classData.renameClass}
        onDeleteClass={classData.deleteClass}
      />
    </div>
  );
};

export default UniBoard;
