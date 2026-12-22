import { Check } from 'lucide-react';
import { scheduleEnergyOf } from '../../utils/scheduleEnergy';
import { angleOfMinute, entryMinutes, minuteOfDay, sectorPath, DAY_MINUTES } from '../../utils/dayDial';

// The big dial's band and arcs, without the hours around them.
const SIZE = 356;
const CENTER = SIZE / 2;
const ARC = { inner: 134, outer: 172 };

/**
 * A priority as a small copy of the day's dial: its rank on the face and its
 * hour on the ring. Finishing it closes the ring.
 */
const PriorityDial = ({ rank, entry }) => {
  const from = entry && minuteOfDay(entry.start);
  // At this size a half hour needs a little help to be seen.
  const to = entry && Math.min(DAY_MINUTES, from + Math.max(45, entryMinutes(entry)));
  return (
    <span className="mini-dial priority-dial" aria-hidden="true">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`}>
        {entry && <path className={`priority-dial__arc is-${scheduleEnergyOf(entry.item.color)?.id || 'unrated'}`}
          d={sectorPath({ from: angleOfMinute(from), to: angleOfMinute(to), center: CENTER, ...ARC, corner: 12, gap: 0 })} />}
        <circle className="priority-dial__ring" cx={CENTER} cy={CENTER} r={(ARC.inner + ARC.outer) / 2} pathLength="1"
          strokeWidth={ARC.outer - ARC.inner} transform={`rotate(-90 ${CENTER} ${CENTER})`} />
      </svg>
      <span className="mini-dial__face sun-raised"><span>{rank}</span><Check strokeWidth={2.6} /></span>
    </span>
  );
};

export default PriorityDial;
