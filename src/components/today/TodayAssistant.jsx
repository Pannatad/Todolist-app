import { useState } from 'react';
import { ArrowUp, Check, ChevronRight, Plus } from 'lucide-react';
import { Sheet, SegmentedControl } from '../../ui';
import { useTask } from '../../context/TaskContext';
import { useDayPlans } from '../../context/DayPlanContext';
import { useChatContext } from '../../context/ChatContext';
import { createGenerativeModel } from '../../services/generativeClient';
import { getAIProviderRequestOptions, getAIProviderLabel } from '../../services/aiProvider';
import { getScheduleItemsForDate, toLocalDateKey as key } from '../../utils/scheduleOccurrences';
import { scheduleEnergyColor } from '../../utils/scheduleEnergy';
import { isTaskArchived, isTaskCompleted } from '../../utils/taskState';
import { updateTopTask } from '../../utils/dayPlan';
import { confirmAction } from '../../utils/confirm';
import PrioritySuggestions from './PrioritySuggestions';
import ScheduleEventModal from '../ScheduleEventModal';
import todayCommand from '../../../ios/Daybook/Planner/TodayCommands.js';
import './assistant.css';

const views = ['Schedule', 'Tasks', 'Priorities'].map(label => ({ id: label.toLowerCase(), label }));
const clock = date => date.toTimeString().slice(0, 5);
const recurring = item => (item.recurrence_type || item.recurrenceType || 'none') !== 'none';
const dateAtNoon = day => new Date(day + 'T12:00');

function snapshot(tasks, events) {
  return [
    ...events.map(item => ({ kind: 'event', id: item.id, title: item.title, time: clock(item.displayTime),
      minutes: item.duration, category: item.category })),
    ...tasks.map(task => ({ kind: 'task', id: task.id, title: task.title, date: key(task.deadline),
      time: task.deadline ? clock(new Date(task.deadline)) : '', completed: isTaskCompleted(task),
      category: task.subject, minutes: task.estimatedTime })),
  ];
}

function eventDraft(item, command, day) {
  const defaults = {};
  if (command.title) defaults.title = command.title;
  if (command.category) defaults.category = command.category;
  if (command.notes) defaults.notes = command.notes;
  if (command.time) defaults.startTime = command.time;
  if (command.minutes) defaults.duration = command.minutes;
  if (item && command.date && !recurring(item)) defaults.date = command.date;
  return { item, defaults, date: dateAtNoon(command.date || day) };
}

function TaskReview({ task, command, day, close }) {
  const { tasks, addTask, updateTask, deleteTask } = useTask();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [date, setDate] = useState(command.date || key(task?.deadline) || (task && !command.time ? '' : day));
  const time = command.time || (task?.deadline ? clock(new Date(task.deadline)) : '09:00');
  const save = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = form.get('title').trim();
    if (!title || saving) return;
    setSaving(true);
    try {
      const data = { title, subject: form.get('category').trim() || null, description: form.get('notes').trim(),
        deadline: date ? date + 'T' + (form.get('time') || '09:00') : null,
        estimatedTime: Number(form.get('minutes')) || null };
      if (task) await updateTask(task.id, data);
      else if (!await addTask(data)) throw new Error();
      close();
    } catch { setError('Could not save the task. Try again.'); }
    finally { setSaving(false); }
  };
  const remove = async () => {
    if (!confirmAction('Delete “' + task.title + '”?')) return;
    setSaving(true);
    try { await deleteTask(task.id); close(); }
    catch { setError('Could not delete the task.'); setSaving(false); }
  };
  return <Sheet open title={task ? 'Edit task' : 'New task'} className="form-sheet" onClose={close}>
    <form className="form-stack" onSubmit={save}>
      <div className="form-group">
        <label className="form-field"><input required name="title" placeholder="Task name" aria-label="Task name" defaultValue={command.title ?? task?.title} /></label>
        <label className="form-field form-field--value">Due date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
        {date && <label className="form-field form-field--value">Time<input type="time" name="time" defaultValue={time} /></label>}
        <label className="form-field form-field--value">Category<input name="category" list="assistant-categories" placeholder="Choose or type" defaultValue={command.category ?? task?.subject ?? ''} /></label>
        <datalist id="assistant-categories">{[...new Set(['Study','Work','Personal', ...tasks.map(t => t.subject).filter(Boolean)])].map(s => <option value={s} key={s} />)}</datalist>
        <label className="form-field form-field--value">Minutes<input name="minutes" type="number" min="0" defaultValue={command.minutes ?? task?.estimatedTime} /></label>
        <label className="form-field"><textarea name="notes" placeholder="Notes" aria-label="Notes" defaultValue={command.notes ?? task?.description ?? ''}/></label>
      </div>
      {error && <p role="alert">{error}</p>}
      <button disabled={saving} className="ui-button ui-button--accent">{task ? 'Save changes' : 'Add task'}</button>
      {task && <button type="button" className="form-option--destructive" disabled={saving} onClick={remove}>Delete task</button>}
    </form>
  </Sheet>;
}

function PriorityReview({ slots, command, day, close }) {
  const { updatePlan } = useDayPlans();
  const [index, setIndex] = useState(command.rank - 1);
  const [title, setTitle] = useState(command.title ?? slots[index].title);
  const apply = value => {
    if (value !== slots[index].title || !value) {
      updatePlan(day, plan => updateTopTask(plan, index, {
        title: value, taskId: null, minutes: 0, subtasks: [], done: false, undoSteps: null,
      }));
    }
    close();
  };
  return <Sheet open title="Daily priority" description={day} className="form-sheet" onClose={close}>
    <form className="form-stack" onSubmit={e => { e.preventDefault(); if (title.trim()) apply(title.trim()); }}>
      <SegmentedControl items={slots.map((_, id) => ({ id, label: '#' + (id + 1) }))} value={index}
        onChange={id => { setIndex(id); if (!command.title) setTitle(slots[id].title); }} ariaLabel="Rank" />
      {slots[index].title && <p>Current priority · {slots[index].title}</p>}
      <label className="form-group form-field"><input aria-label="Priority" placeholder="What matters most?" maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <button className="ui-button ui-button--accent" disabled={!title.trim()}>Save priority</button>
      {slots[index].title && <button type="button" className="form-option--destructive" onClick={() => apply('')}>Clear priority</button>}
    </form>
  </Sheet>;
}

export default function TodayAssistant({ links, now, initialDay, onClose, onToggle }) {
  const { tasks: allTasks, scheduleItems, addScheduleItem, updateScheduleItem, deleteScheduleItem, deleteTask } = useTask();
  const { getPlan } = useDayPlans();
  const { selectedAIProvider } = useChatContext();
  const [day, setDay] = useState(initialDay);
  const [view, setView] = useState('schedule');
  const [input, setInput] = useState('');
  const [message, setMessage] = useState('');
  const [previous, setPrevious] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(null);
  const tasks = allTasks.filter(t => !isTaskArchived(t));
  const events = getScheduleItemsForDate(scheduleItems, day);
  const slotsFor = date => getPlan(date).topTasks.map(slot => ({
    ...slot, title: tasks.find(t => t.id === slot.taskId)?.title ?? slot.title,
  }));
  const slots = slotsFor(day);
  const close = () => setDraft(null);
  const editEvent = item => setDraft({ event: eventDraft(item, {}, day) });
  const editTask = task => setDraft({ task, command: { kind: 'task' } });
  const editPriority = rank => setDraft({ command: { kind: 'priority', rank } });

  const send = async e => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const query = { input, previous, day, today: key(new Date()), now: clock(new Date()) };
      const date = todayCommand({ ...query, dateOnly: true }).day;
      const schedule = getScheduleItemsForDate(scheduleItems, date);
      const args = { ...query, items: snapshot(tasks, schedule), priorities: slotsFor(date).map(s => s.title) };
      let command = todayCommand(args);
      if (command.prompt) {
        const model = createGenerativeModel(getAIProviderRequestOptions(selectedAIProvider));
        try {
          const result = await model.generateContent(command.prompt);
          command = todayCommand({ ...args, reply: result.response.text() });
        } catch {
          setMessage(getAIProviderLabel(selectedAIProvider) + ' couldn’t answer. Check the connection or try “When am I free?” or “Add task Read chapter 2”.');
          return;
        }
      }
      setDay(date);
      setView(command.view);
      setPrevious(input + ' ' + (command.message || ''));
      setInput('');
      setMessage(command.message || '');
      if (!command.action) return;
      if (command.kind === 'priority') { setDraft({ command }); return; }
      const event = command.kind === 'event';
      const item = (event ? schedule : tasks).find(row => row.id === command.id);
      if (command.action !== 'add' && !item) throw new Error();
      if (command.action === 'delete') {
        const single = event && recurring(item);
        if (!confirmAction('Delete “' + item.title + '”' + (single ? ' on ' + date + ' only' : '') + '?')) return;
        if (event) await deleteScheduleItem(item.id, single ? { occurrenceDate: date } : {});
        else await deleteTask(item.id);
        setMessage('Deleted “' + item.title + '”.');
      } else if (event) {
        if (item && recurring(item) && command.date && command.date !== date) {
          setMessage('Recurring events can only change time on this date.');
          return;
        }
        setDraft({ event: eventDraft(item, command, date) });
      } else setDraft({ task: item, command });
    } catch {
      setMessage('Couldn’t finish that request. Choose an item below or try “Add task Read chapter 2”.');
    } finally { setBusy(false); }
  };

  return <>
    <Sheet open title="AI assistant" onClose={onClose} className="form-sheet">
      <div className="today-assistant">
        <form onSubmit={send} className="form-group form-field">
          <input autoFocus aria-label="Ask assistant" placeholder="Add a task, move an event…" value={input} onChange={e => setInput(e.target.value)} disabled={busy}/>
          <button className="bar-button bar-button--primary" disabled={busy || !input.trim()} aria-label="Send"><ArrowUp size={19}/></button>
        </form>
        <p role="status">{busy ? 'Checking your plan…' : message || 'Try “Add task Read chapter 2” or “Set priority 1 to Exam prep”.'}</p>
        <fieldset disabled={busy}>
          <label className="assistant-date">Day<input type="date" value={day} onChange={e => { if (e.target.value) { setDay(e.target.value); setMessage(''); } }}/></label>
          <SegmentedControl items={views} value={view} onChange={id => { setView(id); setMessage(''); }} ariaLabel="Planner snapshot" />
          {view !== 'priorities' && <button className="today-text-button" onClick={() => view === 'tasks' ? editTask() : editEvent()}><Plus size={16}/> Add {view === 'tasks' ? 'task' : 'event'}</button>}
          <div className="form-group">
            {view === 'schedule' && events.map(item => <button key={item.id} className="assistant-row" onClick={() => editEvent(item)}>
              <time>{clock(item.displayTime)}<small>{clock(new Date(+item.displayTime + (item.duration || 60) * 60000))}</small></time>
              <span style={{ borderInlineStart: '3px solid ' + scheduleEnergyColor(item.color) }}>{item.title}<small>{item.category}</small></span><ChevronRight size={15}/>
            </button>)}
            {view === 'schedule' && !events.length && <p>No events on this day.</p>}
            {view === 'tasks' && !tasks.length && <p>No tasks yet.</p>}
            {view === 'tasks' && tasks.map(task => <div key={task.id} className="assistant-row">
              <button className="day-action" aria-pressed={isTaskCompleted(task)} aria-label={'Toggle ' + task.title} onClick={() => onToggle(task)}><Check size={16}/></button>
              <button onClick={() => editTask(task)}>{task.title}<small>{[task.subject, key(task.deadline)].filter(Boolean).join(' · ')}</small></button><ChevronRight size={15}/>
            </div>)}
            {view === 'priorities' && slots.map((slot, i) => <button className="assistant-row" key={slot.id} onClick={() => editPriority(i + 1)}>
              {i + 1}<span>{slot.title || 'Set priority'}</span><ChevronRight size={15}/>
            </button>)}
          </div>
          {view === 'priorities' && slots.some(slot => !slot.title.trim() && !slot.subtasks.length) && (
            <PrioritySuggestions day={day} tasks={tasks} links={links} now={now} slots={slots}
              entries={events.map(item => ({ item, start: item.displayTime, end: new Date(+item.displayTime + (item.duration || 60) * 60000) }))} />
          )}
        </fieldset>
        <p>For more complex requests, {getAIProviderLabel(selectedAIProvider)} receives your question, tasks, priorities and this day’s events.</p>
      </div>
    </Sheet>
    {draft?.event && <ScheduleEventModal isOpen event={draft.event.item} selectedDate={draft.event.date} defaults={draft.event.defaults}
      onClose={close} onSave={data => draft.event.item ? updateScheduleItem(draft.event.item.id, data) : addScheduleItem(data)}
      onDelete={draft.event.item ? deleteScheduleItem : null} />}
    {draft?.command?.kind === 'task' && <TaskReview {...draft} day={day} close={close}/>}
    {draft?.command?.kind === 'priority' && <PriorityReview slots={slots} command={draft.command} day={day} close={close}/>}
  </>;
}
