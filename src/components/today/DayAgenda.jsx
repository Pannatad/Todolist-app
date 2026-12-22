import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { isTaskCompleted } from '../../utils/taskState';
import { scheduleEnergyLabel, scheduleEnergyOf } from '../../utils/scheduleEnergy';
import { normalizeSchedulePriority, schedulePriorityLabel } from '../../utils/schedulePriority';
import { agendaSpan, buildAgenda, entryMinutes, shortTime, spellMinutes } from '../../utils/dayDial';

const FOLD_AFTER = 2;
// In rem: a row's time is centered this far below its top, and two times need
// this much between their centers to read apart.
const TIME_CENTER = 1;
const TIME_CLEARANCE = 1.25;

/** Where now falls in a row, drawn like the hand on the dial. */
const Hand = ({ row, span, now }) => (
  <span className="ribbon-hand" aria-hidden="true" style={{ top: `${(row.elapsed * 100).toFixed(2)}%` }}>
    {/* Kept clear of the next row's own time. */}
    <span className="ribbon-hand__time" style={{ translate: `0 ${Math.min(0, span * (1 - row.elapsed) + TIME_CENTER - TIME_CLEARANCE).toFixed(3)}rem` }}>
      {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '')}
    </span>
  </span>
);

/**
 * The schedule as the dial's ring, cut at the start of the day and unrolled.
 * Longer blocks stand taller, energy keeps its color, and the same hand crosses
 * it at the same moment.
 */
const DayAgenda = ({ entries, now, tasks, eventLinks, ranks, peek, onPeek, onOpen, onCreate, onToggle }) => {
  const [unfolded, setUnfolded] = useState(false);
  const rows = buildAgenda(entries, now);
  // Once the morning is behind you, only the last finished entry stays in view.
  const past = rows.filter(row => row.type === 'event' && row.state === 'past');
  const folded = !unfolded && past.length > FOLD_AFTER;
  const visible = folded ? rows.slice(rows.indexOf(past[past.length - 1])) : rows;
  const hand = visible.find(row => row.state === 'now');
  const over = rows.length > 0 && past.length === entries.length;

  return (
    <section className="agenda" aria-labelledby="agenda-heading">
      <header className="today-head">
        <h2 id="agenda-heading">Schedule</h2>
        <button type="button" className="today-icon" aria-label="Add event" title="Add event" onClick={() => onCreate()}><Plus size={20} aria-hidden="true" /></button>
      </header>
      {rows.length === 0 && <p className="today-quiet">Pick an hour on the dial to add something there.</p>}
      {rows.length > 0 && (
        <div className={`ribbon${folded ? ' is-folded' : ''}${over ? ' is-over' : ''}`}>
          {folded && <button type="button" className="ribbon-fold" onClick={() => setUnfolded(true)}>{past.length - 1} earlier</button>}
          <ol className="ribbon-list" role="list">
            {visible.map(row => {
              const { key, type, state } = row;
              const span = agendaSpan(row);
              const mark = row === hand && <Hand row={row} span={span} now={now} />;
              if (type === 'gap') return (
                <li key={key} className={`ribbon-row is-gap${row.open ? ' is-open' : ''}`} style={{ '--span': `${span}rem` }}>
                  {row.open && (
                    <button type="button" className="ribbon-row__open" onClick={() => onCreate(row.start, Math.min(60, row.minutes))}
                      aria-label={`${spellMinutes(row.minutes)} free from ${shortTime(row.start)}. Add event`}>
                      <span className="ribbon-slot" aria-hidden="true"><Plus size={14} strokeWidth={2.5} /></span>
                      <span className="ribbon-row__free">{spellMinutes(row.minutes)} free</span>
                    </button>
                  )}
                  {mark}
                </li>
              );
              const { entry, lane, lanes } = row;
              const { item } = entry;
              const task = tasks.find(candidate => candidate.id === eventLinks[item.id]);
              const done = isTaskCompleted(task);
              // The hand's own time takes over while the two would touch.
              const startHidden = row === hand && row.elapsed * span < TIME_CENTER + TIME_CLEARANCE;
              return (
                <li key={key} className={`ribbon-row is-${state} is-weight-${normalizeSchedulePriority(item.priority)}${peek === key ? ' is-peeked' : ''}`}
                  aria-current={state === 'now' ? 'time' : undefined} style={{ '--span': `${span}rem` }}
                  onPointerEnter={event => { if (event.pointerType === 'mouse') onPeek(key); }} onPointerLeave={() => onPeek(null)}>
                  <button type="button" className="ribbon-row__open" onClick={() => onOpen(item)}
                    onFocus={event => { if (event.currentTarget.matches(':focus-visible')) onPeek(key); }} onBlur={() => onPeek(null)}>
                    <time className="ribbon-row__time" style={startHidden ? { opacity: 0 } : undefined}>{shortTime(entry.start)}</time>
                    <span className={`ribbon-block is-${scheduleEnergyOf(item.color)?.id || 'unrated'}`} aria-hidden="true"
                      style={lanes > 1 ? { '--lane': lane, '--lanes': lanes } : undefined}>{ranks.get(key)}</span>
                    <span className="ribbon-row__text">
                      <span className={`ribbon-row__title${done ? ' is-done' : ''}`}>{item.title}</span>
                      <span className="sr-only">, {schedulePriorityLabel(item.priority)}, {scheduleEnergyLabel(item.color)}, </span>
                      <span className="ribbon-row__length">
                        {state === 'now' ? `${spellMinutes((entry.end - now) / 60000)} left` : spellMinutes(entryMinutes(entry))}
                      </span>
                    </span>
                  </button>
                  {task && <button type="button" className="today-check" aria-pressed={done}
                    aria-label={`${done ? 'Reopen' : 'Finish'} ${task.title}`} onClick={() => onToggle(task)}><Check size={14} strokeWidth={3} aria-hidden="true" /></button>}
                  {mark}
                </li>
              );
            })}
            {over && <li className="ribbon-row is-gap" aria-hidden="true" style={{ '--span': '1.5rem' }}><Hand row={{ elapsed: 0.5 }} span={3} now={now} /></li>}
          </ol>
        </div>
      )}
    </section>
  );
};

export default DayAgenda;
