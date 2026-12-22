import { useState } from 'react';
import { ArrowUp, CalendarPlus, Check, Flag, Forward, PencilLine, Plus, X } from 'lucide-react';
import { DateLeaf, RowMenu, Sheet } from '../../ui';
import { toast } from '../../ui/Toast';
import { isTaskActive, getTaskChunkEstimate } from '../../utils/taskState';
import { formatEstimate, setTopTaskDone, updateTopTask } from '../../utils/dayPlan';
import { toLocalDateKey } from '../../utils/scheduleOccurrences';
import { attentionQueue } from '../../utils/todayQueue';
import { dueDistance, entryFor, entryKey, entryMinutes, shortTime, spellMinutes } from '../../utils/dayDial';
import { usePrioritySuggestions } from './usePrioritySuggestions';
import PriorityDial from './PriorityDial';
import TopThree from './TopThree';
import DayFocus from './DayFocus';

const ATTENTION_LIMIT = 4;
const titleClass = title => `top-row__title${title.length > 30 ? ' is-long' : ''}`;

const priorityTime = (entry, minutes, now) => {
  if (!entry) return minutes > 0 ? `${formatEstimate(minutes)}, not scheduled` : 'Not scheduled';
  if (entry.end <= now) return `Ended ${shortTime(entry.end)}`;
  if (entry.start <= now) return `Now, ${spellMinutes((entry.end - now) / 60000)} left`;
  return `${shortTime(entry.start)}, ${spellMinutes(entryMinutes(entry))}`;
};

const DueText = ({ deadline, label, now }) => {
  const due = toLocalDateKey(deadline);
  if (!due) return <small>{label}</small>;
  const today = toLocalDateKey(now);
  return <small className={due < today ? 'is-late' : undefined}>{dueDistance(due, today)}</small>;
};

const DueLeaf = ({ deadline, now }) => {
  const due = toLocalDateKey(deadline);
  return <DateLeaf date={due ? new Date(`${due}T12:00`) : null} late={Boolean(due) && due < toLocalDateKey(now)} />;
};

export default function DayTasks({ plan, slots, previousPlan, tasks, entries, events, links, now, edit, changeFocus,
  peek, onPeek, editing, onEditing, onAdd, onOpen, onSchedule, onToggle, onLater, onAll }) {
  const [choosing, setChoosing] = useState(false);
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [recent, setRecent] = useState(null);
  const ranked = slots.map((slot, index) => ({ slot, index })).filter(({ slot }) => slot.title.trim());
  const nextRank = ranked.findIndex(({ slot }) => !slot.done);
  const empty = slots.findIndex(slot => !slot.title.trim() && !slot.subtasks.length);
  const { suggestions, pick, pickAll, fromAI } = usePrioritySuggestions({
    day: toLocalDateKey(now), tasks, entries, links, now, slots,
  });
  const available = tasks.filter(task => isTaskActive(task)
    && !slots.some(slot => slot.taskId === task.id)
    && task.title.toLowerCase().includes(search.trim().toLowerCase()));
  const unfinished = previousPlan.topTasks.filter(slot =>
    slot.title.trim() && !slot.done && !slot.taskId && !slots.some(other => other.title === slot.title)
  );
  const queue = attentionQueue(tasks, slots, events, links, now, now);
  const fresh = queue.find(row => row.task.id === recent);
  const visible = (fresh ? [fresh, ...queue.filter(row => row !== fresh)] : queue).slice(0, ATTENTION_LIMIT);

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

  const choose = () => { setSearch(''); setChoosing(true); };
  const pin = task => edit(current => updateTopTask(current, empty, {
    title: task.title, taskId: task.id, minutes: getTaskChunkEstimate(task) || task.estimatedTime || 0,
  }));
  const unpin = index => edit(current => updateTopTask(current, index, {
    title: '', taskId: null, minutes: 0, subtasks: [], done: false, undoSteps: null,
  }));

  // Pointing at a priority lights up its hour on the dial and the schedule.
  const lights = entry => {
    const key = entry && entryKey(entry);
    return key ? {
      'data-peeked': peek === key || undefined,
      onPointerEnter: event => { if (event.pointerType === 'mouse') onPeek(key); },
      onPointerLeave: () => onPeek(null),
    } : {};
  };

  return (
    <div className="day-side">
      <section className="priorities" aria-labelledby="priorities-heading">
        <header className="today-head">
          <h2 id="priorities-heading">Top 3</h2>
          {ranked.length > 0
            ? <button type="button" className="today-link" onClick={() => onEditing(true)}>Edit</button>
            : suggestions.length > 0 && <span className="today-head__note">{fromAI ? 'Suggested by AI' : 'Suggested'}</span>}
        </header>
        <ol className="top-list" role="list">
          {ranked.map(({ slot, index }, rank) => {
            const steps = slot.task ? [] : slot.subtasks.filter(step => step.title.trim());
            const entry = entryFor(slot, entries, links.events, now);
            return (
              <li key={slot.id} className={`top-row${slot.done ? ' is-done' : ''}${rank === nextRank ? ' is-lead' : ''}`}
                aria-current={rank === nextRank ? 'step' : undefined} {...lights(entry)}>
                <button type="button" className="top-row__mark" aria-pressed={slot.done}
                  aria-label={`${slot.done ? 'Reopen' : 'Complete'} ${slot.title}`} title={slot.done ? 'Reopen' : 'Mark done'}
                  onClick={() => toggle(slot, index)}>
                  <PriorityDial rank={rank + 1} entry={entry} />
                </button>
                <button type="button" className="top-row__name" onClick={() => slot.task ? onOpen(slot.task) : onEditing(true)}>
                  <span className="sr-only">Priority {rank + 1}: </span><span className={titleClass(slot.title)}>{slot.title}</span>
                  {!slot.done && (
                    <span className="top-row__meta">
                      <small>{priorityTime(entry, slot.minutes, now)}</small>
                      {steps.length > 0 && <small>{steps.filter(step => step.done).length} of {steps.length} steps</small>}
                      {slot.task?.deadline && <DueText deadline={slot.task.deadline} now={now} />}
                    </span>
                  )}
                </button>
                <RowMenu label={`Actions for ${slot.title}`} items={[
                  !slot.done && { label: 'Schedule', icon: CalendarPlus, onSelect: () => onSchedule(slot.task, slot) },
                  { label: 'Edit priorities', icon: PencilLine, onSelect: () => onEditing(true) },
                  { label: 'Remove from Top 3', icon: X, onSelect: () => unpin(index) },
                ].filter(Boolean)} />
              </li>
            );
          })}
          {suggestions.map((suggestion, offset) => {
            const { item, title: name } = suggestion;
            const entry = entryFor(item, entries, links.events, now);
            return (
              <li key={`suggestion-${suggestion.index}`} className={`top-row is-suggested${nextRank < 0 && !offset ? ' is-lead' : ''}`} {...lights(entry)}>
                <button type="button" className="top-row__accept" onClick={() => pick(suggestion)} aria-label={`Add ${name} as a priority`}>
                  <span className="top-row__mark"><PriorityDial rank={ranked.length + offset + 1} entry={entry} /></span>
                  <span className="top-row__name">
                    <span className={titleClass(name)}>{name}</span>
                    <span className="top-row__meta">
                      <small>{!entry && item.due ? 'Due today' : priorityTime(entry, item.minutes, now)}</small>
                    </span>
                  </span>
                  <Plus size={20} aria-hidden="true" />
                </button>
              </li>
            );
          })}
          {empty >= 0 && !suggestions.length && (
            <li className="top-row">
              <button type="button" className="top-row__accept" onClick={choose}>
                <span className="top-row__mark"><span className="mini-dial priority-dial is-open" aria-hidden="true"><Plus size={18} /></span></span>
                <span className="top-row__name">{ranked.length ? 'Add another' : 'Choose what matters today'}</span>
              </button>
            </li>
          )}
        </ol>
        {suggestions.length > 0 && (
          <div className="top-actions">
            {suggestions.length > 1 && <button type="button" className="top-actions__keep" onClick={pickAll}>Keep all {suggestions.length}</button>}
            <button type="button" className="today-link" onClick={choose}>Choose your own</button>
          </div>
        )}
      </section>

      <section className="attention" aria-labelledby="attention-heading">
        <header className="today-head">
          <h2 id="attention-heading">Needs attention</h2>
          <button type="button" className="today-link" onClick={onAll}>{queue.length > visible.length ? `All ${queue.length}` : 'All tasks'}</button>
        </header>
        <ul className="due-list" role="list">
          {visible.map(({ task, label }) => (
            <li key={task.id} className="due-row">
              <button type="button" className="due-row__name" onClick={() => onOpen(task)}>
                <DueLeaf deadline={task.deadline} now={now} />
                <span className="due-row__text">
                  <span className="due-row__title">{task.title}</span>
                  <DueText deadline={task.deadline} label={label} now={now} />
                </span>
              </button>
              <RowMenu label={`Actions for ${task.title}`} items={[
                empty >= 0 && { label: 'Add to Top 3', icon: Flag, onSelect: () => pin(task) },
                { label: 'Schedule', icon: CalendarPlus, onSelect: () => onSchedule(task) },
                { label: 'Remind me tomorrow', icon: Forward, onSelect: () => onLater(task) },
              ].filter(Boolean)} />
              <button type="button" className="today-check" aria-label={`Complete ${task.title}`} title="Mark done" onClick={() => onToggle(task)}><Check size={14} strokeWidth={3} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
        <form className="capture capture--row" onSubmit={capture}>
          <span className="date-leaf is-new" aria-hidden="true"><Plus size={18} /></span>
          <input aria-label="Quick add task" placeholder="Add a task" value={title} disabled={saving} enterKeyHint="done" onChange={event => setTitle(event.target.value)} />
          {title.trim() && <button className="capture__save" disabled={saving} aria-label="Save task"><ArrowUp size={16} strokeWidth={2.6} aria-hidden="true" /></button>}
        </form>
      </section>

      <Sheet open={choosing} title="Add a priority" onClose={() => setChoosing(false)}>
        <form className="capture capture--sheet" onSubmit={event => {
          event.preventDefault();
          if (empty < 0 || !search.trim()) return;
          edit(current => updateTopTask(current, empty, { title: search.trim() }));
          setChoosing(false);
        }}>
          <Plus size={17} aria-hidden="true" />
          <input placeholder="Write one, or search your tasks" aria-label="New priority" maxLength={200} value={search} onChange={event => setSearch(event.target.value)} />
          {search.trim() && <button className="capture__save" disabled={empty < 0} aria-label="Add priority"><ArrowUp size={16} strokeWidth={2.6} aria-hidden="true" /></button>}
        </form>
        {!search && unfinished.length > 0 && (
          <section className="choose-group">
            <h3>Unfinished yesterday</h3>
            {unfinished.map(slot => (
              <button key={slot.id} type="button" className="choose-row" disabled={empty < 0} onClick={() => {
                edit(current => updateTopTask(current, empty, slot));
                setChoosing(false);
              }}>{slot.title}</button>
            ))}
          </section>
        )}
        {available.length > 0 && (
          <section className="choose-group">
            <h3>Open tasks</h3>
            {available.map(task => (
              <button key={task.id} type="button" className="choose-row" disabled={empty < 0} onClick={() => { pin(task); setChoosing(false); }}>
                {task.title}{task.deadline && <DueText deadline={task.deadline} now={now} />}
              </button>
            ))}
          </section>
        )}
      </Sheet>
      <Sheet open={editing} title="Priorities & focus" onClose={() => onEditing(false)}>
        <TopThree plan={{ ...plan, topTasks: slots }} onEdit={edit} onLinkedToggle={index => toggle(slots[index], index)} />
        <DayFocus focus={plan.focus} onChange={changeFocus} />
      </Sheet>
    </div>
  );
}
