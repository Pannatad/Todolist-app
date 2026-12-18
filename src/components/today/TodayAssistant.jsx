import { createElement, useEffect, useRef, useState } from 'react';
import { ArrowUp, CalendarDays, Check, ChevronRight, Flag, ListChecks, Plus, Info } from 'lucide-react';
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

const shortcuts = [
  { label: 'Schedule', icon: CalendarDays },
  { label: 'Tasks', icon: ListChecks },
  { label: 'Priorities', icon: Flag },
];
const dateLabel = day => dateAtNoon(day).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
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

function TaskReview({ task, command, day, close, saved }) {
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
      saved((task ? 'Updated' : 'Added') + ' “' + title + '”.', 'tasks');
    } catch { setError('Could not save the task. Try again.'); }
    finally { setSaving(false); }
  };
  const remove = async () => {
    if (!confirmAction('Delete “' + task.title + '”?')) return;
    setSaving(true);
    try { await deleteTask(task.id); saved('Deleted “' + task.title + '”.', 'tasks'); }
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

function PriorityReview({ slots, command, day, close, saved }) {
  const { updatePlan } = useDayPlans();
  const [index, setIndex] = useState(command.rank - 1);
  const [title, setTitle] = useState(command.title ?? slots[index].title);
  const apply = value => {
    if (value !== slots[index].title || !value) {
      updatePlan(day, plan => updateTopTask(plan, index, {
        title: value, taskId: null, minutes: 0, subtasks: [], done: false, undoSteps: null,
      }));
    }
    saved(value ? 'Priority ' + (index + 1) + ' is now “' + value + '”.' : 'Cleared priority ' + (index + 1) + '.', 'priorities');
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
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [info, setInfo] = useState(false);
  const latest = useRef(null);
  const view = messages.at(-1)?.view;
  const append = (role, text, view, pending = false) => setMessages(log => [
    ...(log.at(-1)?.pending ? log.slice(0, -1) : log), { role, text, view, pending },
  ]);
  const answer = (text, view) => append('assistant', text, view);
  useEffect(() => {
    const bubble = latest.current;
    if (!bubble) return;
    const thread = bubble.parentElement;
    // Only scroll the transcript. Scrolling its ancestors can hide the sheet header.
    thread.scrollTop = bubble.offsetTop - 64;
  }, [messages]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(null);
  const tasks = allTasks.filter(t => !isTaskArchived(t));
  const events = getScheduleItemsForDate(scheduleItems, day);
  const slotsFor = date => getPlan(date).topTasks.map(slot => ({
    ...slot, title: tasks.find(t => t.id === slot.taskId)?.title ?? slot.title,
  }));
  const slots = slotsFor(day);
  const close = () => {
    setDraft(null);
    setMessages(log => log.at(-1)?.pending
      ? [...log.slice(0, -1), { role: 'assistant', text: 'No changes made.' }] : log);
  };
  const saved = (text, section) => { setDraft(null); answer(text, section); };
  const show = (section, date) => {
    const label = dateLabel(date);
    if (section === 'tasks') return tasks.length ? 'Here are your tasks.' : 'You have no tasks yet.';
    if (section === 'priorities') return 'Your priorities for ' + label;
    const count = getScheduleItemsForDate(scheduleItems, date).length;
    return count ? count + (count === 1 ? ' event' : ' events') + ' on ' + label : 'Your schedule is clear on ' + label + '.';
  };
  const editEvent = item => setDraft({ event: eventDraft(item, {}, day) });
  const editTask = task => setDraft({ task, command: { kind: 'task' } });
  const editPriority = rank => setDraft({ command: { kind: 'priority', rank } });

  const send = async (text, selectedDay = day) => {
    if (!text.trim() || busy) return;
    const previous = messages.slice(-8).map(({ role, text, view }) => ({ role, text, view }));
    append('user', text.trim());
    setBusy(true);
    try {
      const query = { input: text.trim(), previous, day: selectedDay, today: key(new Date()), now: clock(new Date()) };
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
          answer(getAIProviderLabel(selectedAIProvider) + ' couldn’t answer. Check the connection or try “When am I free?” or “Add task Read chapter 2”.');
          return;
        }
      }
      setDay(date);
      if (!command.action) {
        answer(command.message || show(command.view, date), command.view);
        return;
      }
      if (command.action !== 'delete' || command.kind === 'priority') {
        append('assistant', 'Review the ' + command.kind + ' details before saving.', undefined, true);
      }
      if (command.kind === 'priority') { setDraft({ command }); return; }
      const event = command.kind === 'event';
      const item = (event ? schedule : tasks).find(row => row.id === command.id);
      if (command.action !== 'add' && !item) throw new Error();
      if (command.action === 'delete') {
        const single = event && recurring(item);
        if (!confirmAction('Delete “' + item.title + '”' + (single ? ' on ' + date + ' only' : '') + '?')) { answer('Kept “' + item.title + '”.', command.view); return; }
        if (event) await deleteScheduleItem(item.id, single ? { occurrenceDate: date } : {});
        else await deleteTask(item.id);
        answer('Deleted “' + item.title + '”.', command.view);
      } else if (event) {
        if (item && recurring(item) && command.date && command.date !== date) {
          answer('Recurring events can only change time on this date.', 'schedule');
          return;
        }
        setDraft({ event: eventDraft(item, command, date) });
      } else setDraft({ task: item, command });
    } catch {
      answer('Couldn’t finish that request. Choose an item below or try “Add task Read chapter 2”.');
    } finally { setBusy(false); }
  };

  const saveEvent = async data => {
    const item = draft.event.item;
    if (item) await updateScheduleItem(item.id, data);
    else await addScheduleItem(data);
    if (data.startTime) setDay(key(data.startTime));
    answer((item ? 'Updated' : 'Added') + ' “' + (data.title || draft.event.defaults.title || item?.title) + '”.', 'schedule');
  };

  return <>
    <Sheet open title="AI assistant" onClose={onClose} className="assistant-chat"
      actions={<button className="day-action" aria-label="About this chat" aria-expanded={info} onClick={() => setInfo(!info)}><Info size={19}/></button>}>
      <div className="today-assistant">
        {info && <small>Chat history clears when you close this window. For complex requests, {getAIProviderLabel(selectedAIProvider)} receives recent messages, tasks, priorities and the selected day’s events.</small>}
        <div className="assistant-thread" role="log" aria-label="Conversation">
          <div className="assistant-bubble">What would you like to plan?</div>
          {!messages.length && <div className="assistant-starters">
            {['When am I free?', 'Add a task', 'Set priority 1'].map(text =>
              <button key={text} onClick={() => send(text)}>{text}</button>)}
          </div>}
          {messages.map(({ role, text }, i) => (
            <div key={i} ref={i === messages.length - 1 ? latest : null} className={'assistant-bubble ' + role}>
              <span className="sr-only">{role === 'user' ? 'You' : 'Assistant'} </span>{text}
            </div>
          ))}
          {busy && <div className="assistant-bubble" role="status">Thinking…</div>}
          {view && <div className="assistant-snapshot">
          {view !== 'priorities' && <button className="today-text-button" onClick={() => view === 'tasks' ? editTask() : editEvent()}><Plus size={16}/> Add {view === 'tasks' ? 'task' : 'event'}</button>}
          <div className="form-group">
            {view === 'schedule' && events.map(item => <button key={item.id} className="assistant-row" onClick={() => editEvent(item)}>
              <time>{clock(item.displayTime)}<small>{clock(new Date(+item.displayTime + (item.duration || 60) * 60000))}</small></time>
              <span style={{ borderInlineStart: '3px solid ' + scheduleEnergyColor(item.color) }}>{item.title}<small>{item.category}</small></span><ChevronRight size={15}/>
            </button>)}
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
          </div>}
        </div>
        <div className="assistant-composer">
          <div className="assistant-shortcuts">
            {shortcuts.map(({ label, icon: Icon }) => (
              <button key={label} disabled={busy} onClick={() => send('Show my ' + label.toLowerCase())}>
                {createElement(Icon, { size: 15 })}{label}
              </button>
            ))}
          </div>
          <form className="form-field" onSubmit={e => { e.preventDefault(); if (!busy && input.trim()) { send(input); setInput(''); } }}>
            <input autoFocus aria-label="Ask assistant" placeholder="Message assistant…" value={input} onChange={e => setInput(e.target.value)} />
            <button className="bar-button bar-button--primary" disabled={busy || !input.trim()} aria-label="Send"><ArrowUp size={19}/></button>
          </form>
          <label className="assistant-date">
            <CalendarDays size={13}/>{dateLabel(day)}
            <input aria-label="Planning date" type="date" value={day} disabled={busy} onChange={e => {
              const date = e.target.value;
              if (date) { setDay(date); send('Show my schedule on ' + date, date); }
            }}/>
          </label>
        </div>
      </div>
    </Sheet>
    {draft?.event && <ScheduleEventModal isOpen event={draft.event.item} selectedDate={draft.event.date} defaults={draft.event.defaults}
      onClose={close} onSave={saveEvent}
      onDelete={draft.event.item ? async (id, options) => {
        await deleteScheduleItem(id, options);
        answer('Deleted “' + draft.event.item.title + '”.', 'schedule');
      } : null} />}
    {draft?.command?.kind === 'task' && <TaskReview {...draft} day={day} close={close} saved={saved}/>}
    {draft?.command?.kind === 'priority' && <PriorityReview slots={slots} command={draft.command} day={day} close={close} saved={saved}/>}
  </>;
}
