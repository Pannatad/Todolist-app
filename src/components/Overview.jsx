/* eslint-disable react-hooks/purity */
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, NotebookPen, Sunrise } from 'lucide-react';
import { useTask } from '../context/TaskContext';
import { useGoal } from '../context/GoalContext';
import { useAuth } from '../context/AuthContext';
import { useUserProfile } from '../context/UserProfileContext';
import { useAgentMemory } from '../context/AgentMemoryContext';
import { useProject } from '../context/ProjectContext';
import { useHabit } from '../context/HabitContext';
import { useChatContext } from '../context/ChatContext';
import { useScheduleTemplates } from '../context/ScheduleTemplateContext';
import { useDayPlans } from '../context/DayPlanContext';
import { getScheduleItemsForDate, toLocalDateKey } from '../utils/scheduleOccurrences';
import { buildAssistantSuggestions } from '../services/assistantSuggestions';
import ScheduleEventModal from './ScheduleEventModal';
import TaskModal from './TaskModal';
import AgentConfirmationModal from './AgentConfirmationModal';
import DailyRitualModal from './DailyRitualModal';
import TodaySchedule from './today/TodaySchedule';
import TopThree from './today/TopThree';
import DayFocus from './today/DayFocus';
import SecretarySheet from './today/secretary/SecretarySheet';
import { useAgentCommands } from './today/useAgentCommands';
import { updateFocus, updateTopTask } from '../utils/dayPlan';
import { BarButton, PageHeader, SegmentedControl } from '../ui';
import WeeklySummary from './weekly/WeeklySummary';
import './today/today.css';
import './weekly/weekly-summary.css';

const Overview = ({ onNavigate }) => {
  const { tasks, addTask, updateTask, deleteTask, completeTask, scheduleItems, addScheduleItem, updateScheduleItem, deleteScheduleItem } = useTask();
  const { dailyHighlights, goals } = useGoal();
  const { user } = useAuth();
  const { profile, getProfileSummary } = useUserProfile();
  const { logInteraction, getMemorySummary, getRecentInteractions, generatePatternInsights } = useAgentMemory();
  const { projects } = useProject();
  const { habits, logHabit, getHabitsForDate, getHabitLog } = useHabit();
  const { sendMessage, openSidebar } = useChatContext();
  const { templates: scheduleTemplates, saveTemplate, deleteTemplate } = useScheduleTemplates();
  const { getPlan, updatePlan } = useDayPlans();

  const [nowTick, setNowTick] = useState(Date.now());
  const [summaryView, setSummaryView] = useState('today');
  const [selectedScheduleItem, setSelectedScheduleItem] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showDailyRitual, setShowDailyRitual] = useState(false);
  const [showSecretary, setShowSecretary] = useState(false);
  const [ritualCompletedAt, setRitualCompletedAt] = useState(null);

  const now = useMemo(() => new Date(nowTick), [nowTick]);
  const todayKey = useMemo(() => toLocalDateKey(now), [now]);
  const todayStart = useMemo(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()), [now]);
  const isTomorrow = summaryView === 'tomorrow';
  // The day the page is showing: today, or tomorrow while planning ahead.
  const viewDate = useMemo(() => (
    isTomorrow ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12) : now
  ), [isTomorrow, now]);
  const viewKey = toLocalDateKey(viewDate);
  const dayPlan = getPlan(viewKey);

  const todaySchedule = useMemo(() => getScheduleItemsForDate(scheduleItems || [], now), [now, scheduleItems]);
  const viewSchedule = useMemo(() => (
    isTomorrow ? getScheduleItemsForDate(scheduleItems || [], viewDate) : todaySchedule
  ), [isTomorrow, scheduleItems, todaySchedule, viewDate]);

  // One sorted list of {item, start, end} drives the timeline and energy ribbon.
  const entries = useMemo(() => (
    viewSchedule
      .map((item) => {
        const start = item.displayTime ? new Date(item.displayTime) : new Date(item.startTime || item.start_time);
        return { item, start, end: new Date(start.getTime() + (item.duration || 60) * 60000) };
      })
      .filter((entry) => !Number.isNaN(entry.start.getTime()))
      .sort((left, right) => left.start - right.start)
  ), [viewSchedule]);

  const todaysHabits = useMemo(() => getHabitsForDate(now), [getHabitsForDate, now]);
  const habitItems = useMemo(() => todaysHabits.map((habit) => ({
    ...habit,
    completed: getHabitLog(habit.id, todayKey)?.completed === true,
  })), [getHabitLog, todayKey, todaysHabits]);

  const suggestions = useMemo(
    () => buildAssistantSuggestions({ scheduleToday: todaySchedule, tasks, habitItems, now }),
    [todaySchedule, tasks, habitItems, now]
  );

  const askAgent = (prompt) => { sendMessage(prompt); openSidebar(); };
  const agent = useAgentCommands({ addScheduleItem, addTask, completeTask, dailyHighlights, deleteScheduleItem, deleteTask, deleteTemplate, getMemorySummary, getProfileSummary, getRecentInteractions, goals, habits, logHabit, logInteraction, onNavigate, profile, projects, saveTemplate, scheduleItems, scheduleTemplates, tasks, updateScheduleItem, updateTask, user });

  useEffect(() => {
    const refreshClock = () => setNowTick(Date.now());
    const refreshVisibleClock = () => { if (!document.hidden) refreshClock(); };
    let midnightTimer;
    const scheduleMidnight = () => {
      const current = new Date();
      const nextDay = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);
      midnightTimer = window.setTimeout(() => { refreshClock(); scheduleMidnight(); }, nextDay - current + 50);
    };
    refreshClock();
    scheduleMidnight();
    const timer = window.setInterval(refreshClock, 60000);
    window.addEventListener('focus', refreshClock);
    document.addEventListener('visibilitychange', refreshVisibleClock);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(midnightTimer);
      window.removeEventListener('focus', refreshClock);
      document.removeEventListener('visibilitychange', refreshVisibleClock);
    };
  }, []);
  useEffect(() => {
    try { setRitualCompletedAt(localStorage.getItem(`daily-ritual-completed-${todayKey}`)); } catch { setRitualCompletedAt(null); }
  }, [todayKey]);
  useEffect(() => {
    if (tasks?.length || scheduleItems?.length) generatePatternInsights({ tasks, scheduleItems, habits, sleepData: [] });
  }, [generatePatternInsights, habits, scheduleItems, tasks]);

  const changeTopTask = (index, changes) => updatePlan(viewKey, (plan) => updateTopTask(plan, index, changes));
  const changeFocus = (index, changes) => updatePlan(viewKey, (plan) => updateFocus(plan, index, changes));
  const openTask = (task) => { setSelectedTask(task); setShowTaskModal(true); };
  const openSchedule = (item) => { if (item) { setSelectedScheduleItem(item); setShowScheduleModal(true); } else onNavigate('schedule'); };
  const closeSchedule = () => { setShowScheduleModal(false); };
  // Keep the task until the next open so the sheet can animate out with its content.
  const closeTask = () => { setShowTaskModal(false); };

  const secretary = suggestions.find((suggestion) => suggestion.prompt)
    || { id: 'brief', message: 'Brief me on today', prompt: 'Summarize my day.' };
  const dateLabel = viewDate.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="today-page today-home">
      <PageHeader
        eyebrow={dateLabel}
        title={isTomorrow ? 'Tomorrow' : 'Today'}
        actions={(
          <>
            <BarButton
              icon={NotebookPen}
              label={`Secretary: ${secretary.message}`}
              onClick={() => setShowSecretary(true)}
              aria-haspopup="dialog"
              aria-expanded={showSecretary}
            />
            <BarButton
              icon={ritualCompletedAt ? CheckCircle2 : Sunrise}
              label={ritualCompletedAt ? 'Daily ritual done' : 'Start daily ritual'}
              className={ritualCompletedAt ? 'is-active' : ''}
              onClick={() => setShowDailyRitual(true)}
            />
          </>
        )}
      />

      <div className="today-home__views">
        <SegmentedControl
          items={[
            { id: 'today', label: 'Today', controls: 'today-summary-panel' },
            { id: 'tomorrow', label: 'Tomorrow', controls: 'today-summary-panel' },
            { id: 'week', label: 'This week', controls: 'today-summary-panel' },
          ]}
          value={summaryView}
          onChange={setSummaryView}
          ariaLabel="Summary view"
        />
      </div>

      {/* Phones: one column. iPad and desktop: the plan on the left, the schedule on the right. */}
      <div id="today-summary-panel" role="tabpanel" aria-label={summaryView === 'week' ? 'This week' : isTomorrow ? 'Tomorrow' : 'Today'}>
      {summaryView === 'week' ? <WeeklySummary now={now} onOpenSchedule={openSchedule} onNavigate={onNavigate} /> : (
      <div className="day-board" key={viewKey}>
        <div className="day-board__plan">
          <TopThree plan={dayPlan} isTomorrow={isTomorrow} onChangeTask={changeTopTask} />
          <DayFocus focus={dayPlan.focus} isTomorrow={isTomorrow} onChange={changeFocus} />
        </div>
        <div className="day-board__schedule">
          <TodaySchedule entries={entries} now={now} isToday={!isTomorrow} onOpen={openSchedule} />
        </div>
      </div>
      )}
      </div>

      <SecretarySheet open={showSecretary} onClose={() => setShowSecretary(false)} now={now} onOpenTask={openTask} onOpenSchedule={openSchedule} chatSuggestion={secretary} onAskChat={() => askAgent(secretary.prompt)} />
      <DailyRitualModal isOpen={showDailyRitual} onClose={() => setShowDailyRitual(false)} profile={profile} tasks={tasks} scheduleItems={scheduleItems} habits={todaysHabits} getHabitLog={getHabitLog} logHabit={logHabit} addScheduleItem={addScheduleItem} onOpenTask={openTask} onNavigate={onNavigate} onAskAgent={(action) => { sendMessage(action); openSidebar(); }} onComplete={setRitualCompletedAt} />
      <ScheduleEventModal isOpen={showScheduleModal} onClose={closeSchedule} onSave={async (data) => { if (selectedScheduleItem?.id) await updateScheduleItem(selectedScheduleItem.id, data); else await addScheduleItem(data); closeSchedule(); }} onDelete={selectedScheduleItem?.id ? async (_id, options) => { await deleteScheduleItem(selectedScheduleItem.id, options); closeSchedule(); } : null} event={selectedScheduleItem} selectedDate={selectedScheduleItem ? undefined : todayStart} />
      <TaskModal key={selectedTask?.id || 'new'} isOpen={showTaskModal} onClose={closeTask} onSave={(data) => { if (selectedTask?.id) updateTask(selectedTask.id, data); else addTask(data); closeTask(); }} initialData={selectedTask} mode={selectedTask ? 'edit' : 'create'} />
      <AgentConfirmationModal isOpen={agent.showAgentModal} onClose={agent.clearAgent} onConfirm={agent.execute} onClarifyResponse={(response) => { agent.clearAgent(); agent.submit(response); }} onEditPrompt={(prompt) => { agent.clearAgent(); agent.setOriginalPrompt(prompt); agent.submit(prompt); }} onNavigate={onNavigate} actionPlan={agent.agentPlan} isExecuting={agent.isExecutingActions} originalPrompt={agent.originalPrompt} />
    </div>
  );
};

export default Overview;
