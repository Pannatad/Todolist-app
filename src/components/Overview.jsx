/* eslint-disable react-hooks/purity */
import { createElement, useEffect, useMemo, useState } from 'react';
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
import { getScheduleItemsForDate, toLocalDateKey, toScheduleEntries } from '../utils/scheduleOccurrences';
import { buildAssistantSuggestions } from '../services/assistantSuggestions';
import ScheduleEventModal from './ScheduleEventModal';
import TaskModal from './TaskModal';
import AgentConfirmationModal from './AgentConfirmationModal';
import DailyRitualModal from './DailyRitualModal';
import DayBoard from './today/DayBoard';
import TodayAssistant from './today/TodayAssistant';
import { nextOpening } from '../utils/todayQueue';
import { isTaskCompleted, getTaskChunkEstimate } from '../utils/taskState';
import { toast } from '../ui/Toast';
import SecretarySheet from './today/secretary/SecretarySheet';
import { useAgentCommands } from './today/useAgentCommands';
import { updateFocus } from '../utils/dayPlan';
import { PageHeader } from '../ui';
import './today/today.css';
import './today/day-board.css';

function AssistantFace() {
  return (
    <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
      <path fillRule="evenodd" d="M16 4C7.7 4 2 8 2 15c0 4.1 2.1 7 5.5 9l-.9 4.1c-.2 1 .7 1.5 1.5 1l5.6-3.2 2.3.1c8.3 0 14-4 14-11S24.3 4 16 4Zm-4.5 7a2 2 0 0 0-2 2v4a2 2 0 0 0 4 0v-4a2 2 0 0 0-2-2Zm9 0a2 2 0 0 0-2 2v4a2 2 0 0 0 4 0v-4a2 2 0 0 0-2-2Z" />
    </svg>
  );
}

// Labeled beside the title on wide screens, icon-only in the bar on small ones.
const HeaderTool = ({ icon: Icon, label, hint = label, className = '', ...props }) => (
  <button type="button" className={`bar-button today-tool ${className}`.trim()} aria-label={hint} title={hint} {...props}>
    {createElement(Icon, { size: 18, strokeWidth: 2, 'aria-hidden': true })}
    <span className="today-tool__label">{label}</span>
  </button>
);

const Overview = ({ onNavigate }) => {
  const { tasks, addTask, updateTask, deleteTask, completeTask, restoreTask, scheduleItems, addScheduleItem, updateScheduleItem, deleteScheduleItem } = useTask();
  const { dailyHighlights, goals } = useGoal();
  const { user } = useAuth();
  const { profile, getProfileSummary } = useUserProfile();
  const { logInteraction, getMemorySummary, getRecentInteractions, generatePatternInsights } = useAgentMemory();
  const { projects } = useProject();
  const { habits, logHabit, getHabitsForDate, getHabitLog } = useHabit();
  const { sendMessage, openSidebar } = useChatContext();
  const { templates: scheduleTemplates, saveTemplate, deleteTemplate } = useScheduleTemplates();
  const { getPlan, updatePlan } = useDayPlans();

  const storageKey = `today-links-${user?.id || 'guest'}`;
  const [linkVersion, setLinkVersion] = useState(0);
  const links = useMemo(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved?.events && saved?.later) return saved;
    } catch { /* Local storage is optional. */ }
    return { events: {}, later: {} };
  }, [storageKey, linkVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveLinks = (change) => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey)) || links;
      change(saved);
      localStorage.setItem(storageKey, JSON.stringify(saved));
      setLinkVersion(version => version + 1);
      return true;
    } catch {
      toast('Could not save the task link on this device.', { tone: 'error' });
    }
  };
  const [draft, setDraft] = useState(null);
  const [nowTick, setNowTick] = useState(Date.now());
  const [selectedScheduleItem, setSelectedScheduleItem] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showDailyRitual, setShowDailyRitual] = useState(false);
  const [showAssistant, setShowAssistant] = useState(false);
  const [showSecretary, setShowSecretary] = useState(false);
  const [ritualCompletedAt, setRitualCompletedAt] = useState(null);

  const now = useMemo(() => new Date(nowTick), [nowTick]);
  const todayKey = useMemo(() => toLocalDateKey(now), [now]);
  const todayStart = useMemo(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()), [now]);
  const dayPlan = getPlan(todayKey);
  const previousDate = new Date(now);
  previousDate.setDate(previousDate.getDate() - 1);
  const previousPlan = getPlan(toLocalDateKey(previousDate));

  const todaySchedule = useMemo(() => getScheduleItemsForDate(scheduleItems || [], now), [now, scheduleItems]);
  // One sorted list of {item, start, end} drives the dial and the schedule.
  const entries = useMemo(() => toScheduleEntries(todaySchedule), [todaySchedule]);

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

  const editPlan = (update) => updatePlan(todayKey, update);
  const changeFocus = (index, changes) => updatePlan(todayKey, (plan) => updateFocus(plan, index, changes));
  const openTask = (task) => { setSelectedTask(task); setShowTaskModal(true); };
  const openSchedule = (item) => {
    setDraft(null);
    setSelectedScheduleItem(item);
    setShowScheduleModal(true);
  };
  const schedule = (task, slot, time) => {
    const duration = slot?.minutes || getTaskChunkEstimate(task) || task?.estimatedTime || 30;
    const start = time || nextOpening(entries, now, now, duration);
    const startTime = start.toTimeString().slice(0, 5);
    setDraft({ date: start, taskId: task?.id, defaults: { title: task?.title || slot?.title || '', duration, startTime } });
    setSelectedScheduleItem(null);
    setShowScheduleModal(true);
  };
  const saveSchedule = async data => {
    if (selectedScheduleItem?.id) return updateScheduleItem(selectedScheduleItem.id, data);
    const created = await addScheduleItem(data);
    if (draft?.taskId != null) saveLinks(saved => {
      saved.events[created.id] = draft.taskId;
      delete saved.later[draft.taskId];
    });
  };
  const toggleTask = async task => {
    try {
      if (isTaskCompleted(task)) await restoreTask(task.id);
      else if (task.status === 'seed') await updateTask(task.id, { completed: true, completedAt: new Date().toISOString() });
      else await completeTask(task.id);
    } catch {
      toast('Could not update this task.', { tone: 'error' });
    }
  };
  const later = task => {
    const next = new Date(now);
    next.setDate(next.getDate() + 1);
    if (saveLinks(saved => { saved.later[task.id] = toLocalDateKey(next); })) {
      toast('Moved to tomorrow’s attention list.', {
        action: { label: 'Undo', onClick: () => saveLinks(saved => { delete saved.later[task.id]; }) },
      });
    }
  };
  const closeSchedule = () => { setShowScheduleModal(false); };
  // Keep the task until the next open so the sheet can animate out with its content.
  const closeTask = () => { setShowTaskModal(false); };

  const secretary = suggestions.find((suggestion) => suggestion.prompt)
    || { id: 'brief', message: 'Brief me on today', prompt: 'Summarize my day.' };
  const current = entries.find(entry => entry.start <= now && entry.end > now);
  const next = entries.find(entry => entry.start > now);
  const left = entries.filter(entry => entry.end > now);
  const lastEnd = new Date(Math.max(...left.map(entry => entry.end)));
  const summary = !entries.length ? 'Nothing scheduled'
    : !left.length ? 'Everything on today’s schedule is behind you'
    : `${left.length} ${left.length === 1 ? 'event' : 'events'} left, free after ${lastEnd.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;

  return (
    <div className="today-page today-home">
      <PageHeader
        title={<>{now.toLocaleDateString([], { weekday: 'long' })} <span className="today-date">{now.toLocaleDateString([], { month: 'long', day: 'numeric' })}</span></>}
        subtitle={summary}
        actions={(
          <>
            <HeaderTool icon={NotebookPen} label="Briefing" hint={`Secretary: ${secretary.message}`}
              onClick={() => setShowSecretary(true)} aria-haspopup="dialog" aria-expanded={showSecretary} />
            <HeaderTool icon={ritualCompletedAt ? CheckCircle2 : Sunrise} label={ritualCompletedAt ? 'Ritual done' : 'Daily ritual'}
              hint={ritualCompletedAt ? 'Daily ritual done' : 'Start daily ritual'}
              onClick={() => setShowDailyRitual(true)} />
            <HeaderTool icon={AssistantFace} label="Assistant" hint="AI assistant" className="is-lead"
              onClick={() => setShowAssistant(true)} aria-haspopup="dialog" aria-expanded={showAssistant} />
          </>
        )}
      />

      <DayBoard key={todayKey} entries={entries} now={now} current={current} next={next} plan={dayPlan} previousPlan={previousPlan}
        tasks={tasks} events={scheduleItems} links={links} edit={editPlan} changeFocus={changeFocus}
        onOpenEvent={openSchedule} onCreateEvent={(date, minutes) => schedule(null, minutes && { minutes }, date)}
        onAdd={addTask} onOpen={openTask} onToggle={toggleTask} onSchedule={schedule}
        onLater={later} onAll={() => onNavigate('tasks')} />
      {showAssistant && <TodayAssistant links={links} now={now} initialDay={todayKey} onClose={() => setShowAssistant(false)} onToggle={toggleTask} />}
      <SecretarySheet open={showSecretary} onClose={() => setShowSecretary(false)} now={now} onOpenTask={openTask} onOpenSchedule={openSchedule} chatSuggestion={secretary} onAskChat={() => askAgent(secretary.prompt)} />
      <DailyRitualModal isOpen={showDailyRitual} onClose={() => setShowDailyRitual(false)} profile={profile} tasks={tasks} scheduleItems={scheduleItems} habits={todaysHabits} getHabitLog={getHabitLog} logHabit={logHabit} addScheduleItem={addScheduleItem} onOpenTask={openTask} onNavigate={onNavigate} onAskAgent={(action) => { sendMessage(action); openSidebar(); }} onComplete={setRitualCompletedAt} />
      <ScheduleEventModal key={`event-${selectedScheduleItem?.id || draft?.date.getTime() || 'new'}`} isOpen={showScheduleModal}
        onClose={closeSchedule} onSave={saveSchedule} defaults={draft?.defaults} onDelete={selectedScheduleItem?.id ? async (_id, options) => { await deleteScheduleItem(selectedScheduleItem.id, options); closeSchedule(); } : null} event={selectedScheduleItem} selectedDate={selectedScheduleItem ? undefined : draft?.date || todayStart} />
      <TaskModal key={`task-${selectedTask?.id || 'new'}`} isOpen={showTaskModal} onClose={closeTask} onSave={(data) => { if (selectedTask?.id) updateTask(selectedTask.id, data); else addTask(data); closeTask(); }} initialData={selectedTask} mode={selectedTask ? 'edit' : 'create'} />
      <AgentConfirmationModal isOpen={agent.showAgentModal} onClose={agent.clearAgent} onConfirm={agent.execute} onClarifyResponse={(response) => { agent.clearAgent(); agent.submit(response); }} onEditPrompt={(prompt) => { agent.clearAgent(); agent.setOriginalPrompt(prompt); agent.submit(prompt); }} onNavigate={onNavigate} actionPlan={agent.agentPlan} isExecuting={agent.isExecutingActions} originalPrompt={agent.originalPrompt} />
    </div>
  );
};

export default Overview;
