import { angleOfMinute, sectorPath, DAY_MINUTES } from '../utils/dayDial';

const SIZE = 100;
const CENTER = SIZE / 2;
const ARC = { inner: 37.6, outer: 48.3 };
// At this size a quarter hour needs a little help to be seen.
const MIN_ARC = 40;

/** One block as a small copy of the day's dial: its hours lit on the ring. */
export const HourDial = ({ start, minutes, color, className = '', children }) => (
  <span className={`mini-dial ${className}`.trim()} aria-hidden="true">
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`}>
      <path fill={color} d={sectorPath({
        from: angleOfMinute(start),
        to: angleOfMinute(Math.min(DAY_MINUTES, start + Math.max(MIN_ARC, minutes))),
        center: CENTER, ...ARC, corner: 3.4, gap: 0,
      })} />
    </svg>
    <span className="mini-dial__face sun-raised">{children}</span>
  </span>
);

export default HourDial;
