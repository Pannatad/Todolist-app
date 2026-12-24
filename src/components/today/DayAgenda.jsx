import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import { CheckRing } from '../../ui';
import { isTaskCompleted } from '../../utils/taskState';
import { entryKey, openingMinute } from '../../utils/dayDial';
import { DayColumn, HourAxis } from '../magic/DayColumn';
import { HOUR_HEIGHT, minuteInColumn } from '../magic/scheduleItem';

const NEW_EVENT_MINUTES = 60;

/**
 * Plan's day, standing beside the dial. It opens on what matters now and keeps
 * up with the clock until you scroll it yourself.
 */
const DayAgenda = ({ entries, now, current, next, tasks, eventLinks, ranks, peek, onPeek, onOpen, onCreate, onToggle }) => {
  const scroller = useRef(null);
  const held = useRef(false);
  const hold = () => { held.current = true; };
  const settle = useEffectEvent(() => {
    if (held.current) return;
    const view = (scroller.current.clientHeight / HOUR_HEIGHT) * 60;
    scroller.current.scrollTop = (openingMinute({ now, current, next, view }) / 60) * HOUR_HEIGHT;
  });

  // Opens in place, and finds it again as soon as the window changes size.
  // Leaving the page lets go of a scroll.
  useLayoutEffect(() => {
    settle();
    const observer = new ResizeObserver(() => settle());
    observer.observe(scroller.current);
    return () => { observer.disconnect(); held.current = false; };
  }, []);

  // Keeps up with the clock, but never moves an hour you are about to click.
  useLayoutEffect(() => {
    if (!scroller.current.matches(':hover')) settle();
  }, [now, current, next]);

  // Pointing at an entry on the dial or in the priorities brings it into view.
  useEffect(() => {
    if (!peek) return undefined;
    const timer = window.setTimeout(() => {
      const view = scroller.current?.getBoundingClientRect();
      const block = scroller.current?.querySelector('.is-peeked')?.getBoundingClientRect();
      if (!block || (block.bottom > view.top + 24 && block.top < view.bottom - 48)) return;
      hold();
      scroller.current.scrollTo({
        top: scroller.current.scrollTop + block.top - view.top - view.height * 0.3,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    }, 140);
    return () => window.clearTimeout(timer);
  }, [peek]);

  const createAt = (event) => {
    if (event.target !== event.currentTarget) return;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, minuteInColumn(event.currentTarget, event.clientY));
    const following = entries.find(entry => entry.start > start);
    const room = following ? (following.start - start) / 60000 : NEW_EVENT_MINUTES;
    onCreate(start, Math.max(15, Math.min(NEW_EVENT_MINUTES, room)));
  };

  const keys = new Map(entries.map(entry => [entry.item, entryKey(entry)]));
  const blockProps = (item) => {
    const key = keys.get(item);
    const task = tasks.find(candidate => candidate.id === eventLinks[item.id]);
    const done = isTaskCompleted(task);
    return {
      rank: ranks.get(key),
      done,
      className: peek === key ? 'is-peeked' : '',
      onClick: () => onOpen(item),
      onPointerEnter: event => { if (event.pointerType === 'mouse') onPeek(key); },
      onPointerLeave: () => onPeek(null),
      onFocus: event => { if (event.currentTarget.matches(':focus-visible')) onPeek(key); },
      onBlur: () => onPeek(null),
      action: task && (
        <button type="button" className="task-check" aria-pressed={done} aria-label={`${done ? 'Reopen' : 'Finish'} ${task.title}`} onClick={() => onToggle(task)}>
          <CheckRing />
        </button>
      ),
    };
  };

  return (
    <section className="agenda" aria-labelledby="agenda-heading">
      <header className="today-head">
        <h2 id="agenda-heading">Schedule</h2>
        <button type="button" className="today-icon" aria-label="Add event" title="Add event" onClick={() => onCreate()}><Plus size={20} aria-hidden="true" /></button>
      </header>
      <div className="day-scroll" ref={scroller} onWheel={hold} onTouchMove={hold} onFocus={hold}>
        <div className="day-scroll__day">
          <HourAxis now={now} />
          <DayColumn items={entries.map(entry => entry.item)} now={now} nowLine="solid" eventProps={blockProps} onClick={createAt} />
        </div>
      </div>
    </section>
  );
};

export default DayAgenda;
