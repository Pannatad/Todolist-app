import { createElement, useState } from 'react';
import { CalendarPlus, Check, ChevronRight, Flag, Forward, Plus, X } from 'lucide-react';
import { RowMenu, Sheet } from '../../ui';
import { toast } from '../../ui/Toast';
import { isTaskActive, isTaskCompleted, getTaskChunkEstimate } from '../../utils/taskState';
import { setTopTaskDone, updateTopTask } from '../../utils/dayPlan';
import { toLocalDateKey } from '../../utils/scheduleOccurrences';
import { attentionQueue, deadlineCountdown } from '../../utils/todayQueue';
import DeadlineCountdown from '../DeadlineCountdown';
import TopThree from './TopThree';
import PrioritySuggestions from './PrioritySuggestions';
import DayFocus from './DayFocus';

const Action = ({ label, icon: Icon, onClick, pressed }) => (
  <button type="button" className="day-action" title={label} aria-label={label} aria-pressed={pressed} onClick={onClick}>
    {createElement(Icon, { size: 17, "aria-hidden": true })}
  </button>
);

function priorityDetails(slot, date, now) {
  const due = toLocalDateKey(slot.task?.deadline);
  const details = [];
  if (due) {
    if (due < toLocalDateKey(now)) details.push('Overdue');
    else if (due === toLocalDateKey(date)) details.push(toLocalDateKey(date) === toLocalDateKey(now) ? 'Due today' : 'Due tomorrow');
    else details.push('Due ' + new Date(due + 'T12:00').toLocaleDateString([], { month: 'short', day: 'numeric' }));
  }
  if (slot.minutes) details.push(`${slot.minutes} min`);
  return details.join(' · ');
}

export default function DayTasks({ plan, previousPlan, tasks, entries, events, links, date, now, tomorrow, edit, changeFocus,
  onAdd, onOpen, onSchedule, onToggle, onLater, onAll }) {
  const [editing, setEditing] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [recent, setRecent] = useState(null);
  const slots = plan.topTasks.map(slot => {
    const task = tasks.find(item => item.id === slot.taskId);
    return task ? { ...slot, title: task.title, done: isTaskCompleted(task), task } : slot;
  });
  const ranked = slots.map((slot, index) => ({ slot, index })).filter(({ slot }) => slot.title.trim());
  const nextRank = ranked.findIndex(({ slot }) => !slot.done);
  const empty = slots.findIndex(slot => !slot.title.trim() && !slot.subtasks.length);
  const available = tasks.filter(task => isTaskActive(task)
    && !slots.some(slot => slot.taskId === task.id)
    && task.title.toLowerCase().includes(search.trim().toLowerCase()));
  const unfinished = previousPlan.topTasks.filter(slot =>
    slot.title.trim() && !slot.done && !slot.taskId && !slots.some(other => other.title === slot.title)
  );
  const queue = attentionQueue(tasks, slots, events, links, date, now);
  const fresh = queue.find(row => row.task.id === recent);
  const visible = (fresh ? [fresh, ...queue.filter(row => row !== fresh)] : queue).slice(0, 3);

  const capture = async event => {
    event.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      const created = await onAdd({ title: title.trim() });
      if (!created) throw new Error();
      setRecent(created.id);
      setTitle('');
    } catch {
      toast('Could not save the task. Try again.', { tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const toggle = (slot, index) => {
    if (slot.task) onToggle(slot.task);
    else edit(current => setTopTaskDone(current, index, !slot.done));
  };

  const pin = task => edit(current => updateTopTask(current, empty, {
    title: task.title, taskId: task.id, minutes: getTaskChunkEstimate(task) || task.estimatedTime || 0,
  }));
  const unpin = index => edit(current => updateTopTask(current, index, {
    title: '', taskId: null, minutes: 0, subtasks: [], done: false, undoSteps: null,
  }));

  return (
    <aside className="day-tasks">
      <section>
        <header className="plan-head">
          <h2>Top 3 priorities</h2>
          <button className="today-text-button" onClick={() => setEditing(true)}>Edit</button>
        </header>
        {ranked.map(({ slot, index }, rank) => (
          <div className="day-line" key={slot.id} aria-current={rank === nextRank ? 'step' : undefined}>
            <button type="button" className="priority-rank" aria-pressed={slot.done}
              aria-label={`${slot.done ? 'Reopen' : 'Complete'} ${slot.title}`}
              title={`Priority ${rank + 1} · ${slot.done ? 'Reopen' : 'Mark done'}`}
              onClick={() => toggle(slot, index)}>
              <span aria-hidden="true">{slot.done ? <Check size={15} strokeWidth={2.5} /> : rank + 1}</span>
            </button>
            <button className="day-name" onClick={() => slot.task ? onOpen(slot.task) : setEditing(true)}>
              <span className="sr-only">Priority {rank + 1}: </span>{slot.title}
              {(slot.minutes > 0 || slot.task?.deadline) && <small>{priorityDetails(slot, date, now)}</small>}
            </button>
            {!slot.done && <Action icon={CalendarPlus} label={`Schedule ${slot.title}`} onClick={() => onSchedule(slot.task, slot)} />}
            {slot.taskId != null && <Action icon={X} label={`Unpin ${slot.title}`} onClick={() => unpin(index)} />}
          </div>
        ))}
        {empty >= 0 && <button className="day-add" onClick={() => { setSearch(''); setChoosing(true); }}><Plus size={16}/> Add priority</button>}
        {empty >= 0 && <PrioritySuggestions day={toLocalDateKey(date)} tasks={tasks} entries={entries}
          links={links} now={now} slots={slots} />}
      </section>
      <section>
        <header className="plan-head">
          <h2>Needs attention</h2>
          <button className="today-text-button" onClick={onAll}>All tasks</button>
        </header>
        <form className="day-capture" onSubmit={capture}>
          <input aria-label="Quick add task" placeholder="Add a task…" value={title} disabled={saving} onChange={e => setTitle(e.target.value)} />
          <button className="day-action" disabled={!title.trim() || saving} aria-label="Save task"><Plus size={19}/></button>
        </form>
        {visible.map(({ task, label }) => {
          const countdown = deadlineCountdown(task.deadline, now);
          const actions = [
            empty >= 0 && { label: 'Add to Top 3', icon: Flag, onSelect: () => pin(task) },
            { label: 'Schedule', icon: CalendarPlus, onSelect: () => onSchedule(task) },
            !tomorrow && { label: 'Remind me tomorrow', icon: Forward, onSelect: () => onLater(task) },
          ].filter(Boolean);
          return (
            <div className="day-line" key={task.id}>
              <Action icon={Check} pressed={false} label={`Complete ${task.title}`} onClick={() => onToggle(task)} />
              <button className="day-name" onClick={() => onOpen(task)}>
                {task.title}
                {!countdown?.overdue && <small>{label}</small>}
              </button>
              <DeadlineCountdown countdown={countdown} deadline={task.deadline} />
              <RowMenu label={`Actions for ${task.title}`} items={actions} />
            </div>
          );
        })}
      </section>
      <button className="day-add" onClick={() => setEditing(true)}>
        {plan.focus.filter(item => item.text).map(item => item.text).join(' · ') || 'Daily focus'} <ChevronRight size={16}/>
      </button>
      <Sheet open={choosing} title="Add priority" onClose={() => setChoosing(false)}>
        <form className="day-capture" onSubmit={event => {
          event.preventDefault();
          if (empty < 0 || !search.trim()) return;
          edit(current => updateTopTask(current, empty, { title: search.trim() }));
          setChoosing(false);
        }}>
          <input placeholder="Write a priority or search tasks" aria-label="New priority" maxLength={200} value={search} onChange={event => setSearch(event.target.value)} />
          <button className="today-text-button" disabled={empty < 0 || !search.trim()}>Add</button>
        </form>
        {!search && <button className="day-add" onClick={() => { setChoosing(false); setEditing(true); }}><Plus size={16}/> Write a priority</button>}
        {!search && unfinished.length > 0 && (
          <>
            <h3>{tomorrow ? 'From today' : 'Unfinished yesterday'}</h3>
            {unfinished.map(slot => (
              <div className="day-line" key={slot.id}>
                <button className="day-name" disabled={empty < 0} onClick={() => {
                  edit(current => updateTopTask(current, empty, slot));
                  setChoosing(false);
                }}>{slot.title}</button>
              </div>
            ))}
            <h3>Open tasks</h3>
          </>
        )}
        {available.map(task => (
          <div className="day-line" key={task.id}>
            <button className="day-name" disabled={empty < 0} onClick={() => { pin(task); setChoosing(false); }}>{task.title}</button>
          </div>
        ))}
      </Sheet>
      <Sheet open={editing} title="Priorities & focus" onClose={() => setEditing(false)}>
        <TopThree plan={{ ...plan, topTasks: slots }} isTomorrow={tomorrow} onEdit={edit} onLinkedToggle={index => toggle(slots[index], index)} />
        <DayFocus focus={plan.focus} isTomorrow={tomorrow} onChange={changeFocus} />
      </Sheet>
    </aside>
  );
}
