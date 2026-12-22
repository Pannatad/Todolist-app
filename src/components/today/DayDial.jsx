import { useMemo, useState } from 'react';
import { buildEnergyBlocks, formatEstimate, summarizeEnergy } from '../../utils/dayPlan';
import { scheduleEnergyOf, scheduleEnergyLabel } from '../../utils/scheduleEnergy';
import { normalizeSchedulePriority } from '../../utils/schedulePriority';
import {
  DAY_MINUTES, angleOfMinute, buildDialSegments, entryMinutes, minuteAtPoint, minuteOfDay, pointAt, sectorPath, spellMinutes,
} from '../../utils/dayDial';

const SIZE = 440;
const CENTER = SIZE / 2;
const LABELS = 208;
const TICKS = 190;
// The face covers everything inside BAND.inner; arcs sit centered in the band.
const BAND = { inner: 130, outer: 178 };
const ARC = { inner: 137, outer: 171 };
const NEW_BLOCK = 60;

const timeLabel = date => date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dateAtMinute = (day, minute) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minute);
const arcPath = (from, to, lane = 0, lanes = 1) => {
  const width = (ARC.outer - ARC.inner) / lanes;
  return sectorPath({
    from: angleOfMinute(from), to: angleOfMinute(to), center: CENTER,
    inner: ARC.inner + width * lane + (lane ? 1 : 0), outer: ARC.inner + width * (lane + 1) - (lane < lanes - 1 ? 1 : 0),
    corner: 7,
  });
};

// The four corners of the day are written out; the hours between are numerals.
const HOURS = Array.from({ length: 8 }, (_, index) => {
  const minute = index * 180;
  const label = new Date(2000, 0, 1, index * 3).toLocaleTimeString([], { hour: 'numeric' });
  const side = index === 2 ? -1 : index === 6 ? 1 : 0;
  return {
    minute,
    label: index === 0 ? 'Midnight' : index === 4 ? 'Noon' : side ? label : label.replace(/\s?[AP]M$/i, ''),
    // Labels at the sides grow outward so they never touch their tick.
    place: side ? { x: CENTER + side * (TICKS + 8), y: CENTER } : pointAt(LABELS, angleOfMinute(minute), CENTER),
    anchor: side < 0 ? 'end' : side > 0 ? 'start' : 'middle',
  };
});
const TICK_MARKS = Array.from({ length: 96 }, (_, index) => {
  const angle = angleOfMinute(index * 15);
  const hour = index % 4 === 0;
  const from = pointAt(TICKS - (hour ? 5 : 2.5), angle, CENTER);
  const to = pointAt(TICKS + (hour ? 2 : 0), angle, CENTER);
  return { key: index, hour, x1: from.x, y1: from.y, x2: to.x, y2: to.y };
});

const Face = ({ eyebrow, title, meta }) => (
  <>
    {eyebrow && <span className="dial-face__eyebrow">{eyebrow}</span>}
    <span className={`dial-face__title${title.length > 34 ? ' is-longest' : title.length > 15 ? ' is-long' : ''}`}>{title}</span>
    {meta && <span className="dial-face__meta">{meta}</span>}
  </>
);

/**
 * Today as a sundial. Schedule blocks sit where they fall in the day, colored
 * by energy; the hand points at now and the face casts its shadow away from it.
 * The dial is a picture of the schedule list, which carries the same actions
 * for keyboards and screen readers.
 */
const DayDial = ({ entries, now, current, next, peek, onPeek, onOpen, onCreate }) => {
  const [slot, setSlot] = useState(null);
  const [intro, setIntro] = useState(true);
  const segments = useMemo(() => buildDialSegments(entries), [entries]);
  const nowMinute = minuteOfDay(now);
  const angle = angleOfMinute(nowMinute);
  const sun = pointAt(1, angle);
  const nowLabel = pointAt(LABELS, angle, CENTER);
  const energy = summarizeEnergy(buildEnergyBlocks(entries)).map(group => `${group.label} ${formatEstimate(group.minutes)}`).join(', ');
  const peeked = segments.find(segment => segment.key === peek)?.entry;

  const slotAt = event => {
    const box = event.currentTarget.ownerSVGElement.getBoundingClientRect();
    const minute = minuteAtPoint(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
    const following = segments.find(segment => segment.from > minute);
    return { from: minute, to: Math.min(DAY_MINUTES, minute + NEW_BLOCK, following?.from ?? DAY_MINUTES) };
  };

  let face;
  if (slot) {
    face = { eyebrow: 'Add at', title: timeLabel(dateAtMinute(now, slot.from)), meta: `${spellMinutes(slot.to - slot.from)} open` };
  } else if (peeked) {
    const must = normalizeSchedulePriority(peeked.item.priority) === 3;
    face = {
      eyebrow: `${timeLabel(peeked.start)} – ${timeLabel(peeked.end)}`,
      title: peeked.item.title,
      meta: [spellMinutes(entryMinutes(peeked)), scheduleEnergyLabel(peeked.item.color), must && 'Must'].filter(Boolean).join(' · '),
    };
  } else if (current) {
    face = { eyebrow: 'Now', title: current.item.title, meta: `${spellMinutes((current.end - now) / 60000)} left` };
  } else if (next) {
    face = { eyebrow: 'Up next', title: next.item.title, meta: `in ${spellMinutes((next.start - now) / 60000)}` };
  } else {
    face = entries.length
      ? { eyebrow: 'That’s everything', title: 'Free evening' }
      : { title: 'An open day', meta: 'Add your first event' };
    if (entries.length && now.getHours() < 17) face.title = 'Free for the day';
  }
  const target = current || next;
  const act = () => { if (target) onOpen(target.item); else onCreate(); };
  const action = target
    ? `${current ? 'Now' : 'Up next'}: ${target.item.title}, ${face.meta || ''}. Open details`
    : `${face.title}. Add event`;

  return (
    <div className="dial" data-intro={intro || undefined} style={{ '--sun-x': sun.x.toFixed(3), '--sun-y': sun.y.toFixed(3) }}>
      <span className="dial__band" aria-hidden="true" />
      <svg className="dial__chart" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img"
        aria-label={entries.length ? `Your day by energy: ${energy}` : 'Nothing scheduled today'}>
        <defs>
          <mask id="dial-reveal" maskUnits="userSpaceOnUse" x="0" y="0" width={SIZE} height={SIZE}>
            <circle className="dial__reveal" cx={CENTER} cy={CENTER} r={(BAND.inner + BAND.outer) / 2} pathLength="1"
              fill="none" stroke="#fff" strokeWidth={BAND.outer - BAND.inner + 12} transform={`rotate(90 ${CENTER} ${CENTER})`} />
          </mask>
        </defs>
        {TICK_MARKS.map(({ key, hour, ...line }) => <line key={key} className={`dial__tick${hour ? ' is-hour' : ''}`} {...line} />)}
        {HOURS.map(({ minute, label, place, anchor }) => {
          const away = Math.abs(minute - nowMinute);
          return Math.min(away, DAY_MINUTES - away) < 65 ? null
            : <text key={minute} className="dial__hour" x={place.x} y={place.y} textAnchor={anchor}>{label}</text>;
        })}
        <circle className="dial__open" cx={CENTER} cy={CENTER} r={(BAND.inner + BAND.outer) / 2} strokeWidth={BAND.outer - BAND.inner}
          onPointerMove={event => { if (event.pointerType === 'mouse') setSlot(slotAt(event)); }}
          onPointerLeave={() => setSlot(null)}
          onClick={event => { const { from, to } = slotAt(event); setSlot(null); onCreate(dateAtMinute(now, from), to - from); }} />
        {slot && slot.to - slot.from >= 15 && <path className="dial__slot" d={arcPath(slot.from, slot.to)} />}
        <g mask={intro ? 'url(#dial-reveal)' : undefined}>
          {segments.map(({ key, entry, from, to, lane, lanes }) => (
            <path key={key} d={arcPath(from, to, lane, lanes)}
              className={`dial__arc is-${scheduleEnergyOf(entry.item.color)?.id || 'unrated'}${entry.end <= now ? ' is-past' : ''}${peek === key ? ' is-peeked' : ''}`}
              onPointerEnter={event => { if (event.pointerType === 'mouse') onPeek(key); }}
              onPointerLeave={() => onPeek(null)}
              onClick={() => onOpen(entry.item)} />
          ))}
        </g>
        <g className="dial__hand" style={{ '--turn': `${(angle * 180 / Math.PI).toFixed(2)}deg` }}
          onAnimationEnd={() => setIntro(false)}>
          <line className="dial__hand-edge" x1={CENTER} x2={CENTER} y1={CENTER - ARC.inner} y2={CENTER - ARC.outer} />
          <line x1={CENTER} x2={CENTER} y1={CENTER - BAND.inner - 1} y2={CENTER - BAND.outer - 4} />
        </g>
        <text className="dial__hour is-now" x={nowLabel.x} y={nowLabel.y} textAnchor="middle">{timeLabel(now).replace(/\s?[AP]M$/i, '')}</text>
      </svg>
      <button type="button" className="dial-face" onClick={act} aria-label={action}>
        <Face key={`${face.eyebrow}${face.title}`} {...face} />
      </button>
    </div>
  );
};

export default DayDial;
