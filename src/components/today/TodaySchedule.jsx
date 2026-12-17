import { useLayoutEffect, useRef } from 'react';
import { Check, Plus } from 'lucide-react';
import { isTaskCompleted } from '../../utils/taskState';
import { scheduleEnergyColor } from '../../utils/scheduleEnergy';
import EnergyRibbon from './EnergyRibbon';

const HOUR_HEIGHT = 68;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

const timeLabel = (date) => date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const hourLabel = (date) => date.toLocaleTimeString([], { hour: 'numeric' });

const durationLabel = (minutes) => {
  if (!minutes) return '';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
};

const buildTimeScale = now => {
  const rangeStart = new Date(now);
  rangeStart.setHours(0, 0, 0, 0);
  const rangeEnd = new Date(rangeStart);
  rangeEnd.setDate(rangeEnd.getDate() + 1);
  const hours = (rangeEnd - rangeStart) / HOUR_MS;
  return {
    rangeStart, rangeEnd, height: hours * HOUR_HEIGHT,
    ticks: Array.from({ length: hours }, (_, index) => new Date(rangeStart.getTime() + index * HOUR_MS)),
  };
};

// Only events in the same overlapping group share horizontal space.
const assignLanes = entries => {
  const placed = [];
  let ends = [];
  for (const entry of entries) {
    if (ends.every(end => end <= entry.start)) {
      ends = [];
    }
    let lane = ends.findIndex(end => end <= entry.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = Math.max(entry.end.getTime(), entry.start.getTime() + 15 * MINUTE_MS);
    const block = { entry, lane, ends };
    placed.push(block);
  }
  return placed;
};

const Block = ({ entry, isPast, lane, laneCount, scale, onOpen, task, onToggle, active }) => {
  const color = scheduleEnergyColor(entry.item.color);
  const minutes = Math.max(1, Math.round((entry.end - entry.start) / MINUTE_MS));
  const height = Math.max(15, (minutes / 60) * HOUR_HEIGHT - 2);
  const top = ((entry.start.getTime() - scale.rangeStart.getTime()) / HOUR_MS) * HOUR_HEIGHT + 1;
  const compact = height < 44;

  return (
    <div className={`day-event${active ? ' current' : ''}`} style={{
      top, height, left: `${lane * 100 / laneCount}%`, width: `${100 / laneCount}%`,
    }}>
    <button
      type="button"
      onClick={() => onOpen(entry.item)}
      aria-label={`${entry.item.title}, ${timeLabel(entry.start)} to ${timeLabel(entry.end)}`}
      className={`timeline-block${compact ? ' is-compact' : ''}${isPast ? ' is-past' : ''}`}
      style={{ '--event': color, paddingRight: task ? '2.25rem' : undefined }}
    >
      <span className="timeline-block__title">{entry.item.title}</span>
      {!compact && <span className="timeline-block__time">{timeLabel(entry.start)} · {durationLabel(minutes)}</span>}
    </button>
    {task && <button className="event-check" aria-label={`${isTaskCompleted(task) ? 'Reopen' : 'Finish'} ${task.title}`}
      aria-pressed={isTaskCompleted(task)} onClick={() => onToggle(task)}><Check size={14}/></button>}
    </div>
  );
};

const TodaySchedule = ({ entries, now, current, onOpen, onCreate, tasks, eventLinks, onToggle }) => {
  const scroll = useRef(null);
  const scale = buildTimeScale(now);
  const placed = assignLanes(entries);
  const offset = (now - scale.rangeStart) / HOUR_MS;
  const initial = useRef(offset);
  useLayoutEffect(() => {
    scroll.current.scrollTop = Math.max(0, (initial.current - 0.8) * HOUR_HEIGHT);
  }, []);
  const gaps = [];
  let cursor = now;
  for (const entry of entries) {
    const minutes = Math.floor((entry.start - cursor) / MINUTE_MS);
    if (minutes >= 45) gaps.push({ start: cursor, minutes });
    if (entry.end > cursor) cursor = entry.end;
  }
  const nowPosition = offset * HOUR_HEIGHT;

  return (
    <section className="day-card day-schedule" aria-labelledby="today-timeline-heading">
      <header className="day-card__head">
        <h2 id="today-timeline-heading">Schedule</h2>
        <div className="day-tools">
          <button className="today-text-button" onClick={() => scroll.current.scrollTo({ top: Math.max(0, (offset - 0.8) * HOUR_HEIGHT), behavior: 'smooth' })}>Now</button>
          <button className="day-action" aria-label="Add event" onClick={() => onCreate()}><Plus size={19}/></button>
        </div>
      </header>
      <EnergyRibbon entries={entries} />
      <div className="today-timeline" ref={scroll}>
          <div
            className="timeline"
            style={{ height: `${scale.height}px` }}
            aria-label={`Schedule from ${timeLabel(scale.rangeStart)} to ${timeLabel(scale.rangeEnd)}`}
          >
            {scale.ticks.map((tick, index) => {
              const hidden = Math.abs(index * HOUR_HEIGHT - nowPosition) < 12;
              return (
                <div key={tick.toISOString()} className="timeline__tick" style={{ top: `${index * HOUR_HEIGHT}px` }}>
                  <time className={hidden ? 'is-hidden' : undefined}>{hourLabel(tick)}</time>
                  <span aria-hidden="true" />
                </div>
              );
            })}

            <div className="timeline__track">
              {scale.ticks.map((hour, index) => (
                <button key={hour.toISOString()} className="day-slot" style={{ top: index * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                  aria-label={`Add at ${timeLabel(hour)}`} onClick={event => {
                    const fraction = event.detail ? (event.clientY - event.currentTarget.getBoundingClientRect().top) / HOUR_HEIGHT : 0;
                    onCreate(new Date(hour.getTime() + Math.floor(fraction * 4) * 15 * MINUTE_MS));
                  }} />
              ))}
              {gaps.map(gap => <span key={gap.start.toISOString()} className="day-gap"
                style={{ top: ((gap.start - scale.rangeStart) / HOUR_MS * HOUR_HEIGHT) + 12 }}>{durationLabel(gap.minutes)} free</span>)}
              {placed.map(({ entry, lane, ends }) => (
                <Block
                  key={entry.item.id || `${entry.start.toISOString()}-${entry.item.title}`}
                  entry={entry}
                  isPast={entry.end <= now}
                  lane={lane}
                  laneCount={ends.length}
                  active={current === entry}
                  task={tasks.find(task => task.id === eventLinks[entry.item.id])}
                  onToggle={onToggle}
                  scale={scale}
                  onOpen={onOpen}
                />
              ))}
            </div>

              <div className="timeline__now" style={{ top: `${nowPosition}px` }} aria-hidden="true">
                <time>{timeLabel(now).replace(/\s?[AP]M$/i, '')}</time>
                <span className="timeline__now-dot" />
                <span className="timeline__now-line" />
              </div>
          </div>
      </div>
    </section>
  );
};

export default TodaySchedule;
