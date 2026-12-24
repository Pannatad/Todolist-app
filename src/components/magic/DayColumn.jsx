import { Flag } from 'lucide-react';
import { getScheduleOverlapLayout, SCHEDULE_ITEM_KINDS } from '../../services/magicSchedule';
import { minuteOfDay } from '../../utils/dayDial';
import { scheduleEnergyColor } from '../../utils/scheduleEnergy';
import { normalizeSchedulePriority, schedulePriorityClass, schedulePriorityLabel } from '../../utils/schedulePriority';
import { HOUR_HEIGHT, itemDuration, itemEnd, itemKind, itemStart, parentId, rangeLabel, timeLabel } from './scheduleItem';
import './day-column.css';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const hourLabel = (hour) => new Date(2000, 0, 1, hour % 24).toLocaleTimeString([], { hour: 'numeric' });
const offsetOf = (minute) => (minute / 60) * HOUR_HEIGHT;
const SHELL_HEADER = 26;

/** The hours beside a day, midnight to midnight. Pass `now` to mark the time. */
export const HourAxis = ({ now = null }) => {
    const minute = now ? minuteOfDay(now) : null;
    return (
        <div className="magic-time-axis">
            {[...HOURS, 24].map((hour) => (
                <span
                    key={hour}
                    className={minute !== null && Math.abs(hour * 60 - minute) < 16 ? 'is-covered' : undefined}
                    style={{ top: hour * HOUR_HEIGHT }}
                >
                    {hourLabel(hour)}
                </span>
            ))}
            {now && <span className="magic-time-axis__now" style={{ top: offsetOf(minute) }} aria-hidden="true">{timeLabel(now)}</span>}
        </div>
    );
};

/**
 * One schedule entry: hue is its energy, depth its priority. `rank` numbers it,
 * `done` strikes it through, and `action` puts a control in its corner.
 */
const EventBlock = ({ item, parent, lane = { laneIndex: 0, laneCount: 1 }, now, className = '', rank = null, done = false, action = null, ...props }) => {
    const start = itemStart(item);
    const minutes = minuteOfDay(start);
    const shell = itemKind(item) === SCHEDULE_ITEM_KINDS.FLEXIBLE_SHELL;
    const nested = Boolean(parentId(item));
    let top = offsetOf(minutes);
    let height = Math.max(16, offsetOf(itemDuration(item)));
    // An activity that starts with its shell leaves the shell's title showing.
    if (parent && minuteOfDay(itemStart(parent)) === minutes) {
        top += SHELL_HEADER;
        height = Math.max(24, height - SHELL_HEADER);
    }
    const priority = normalizeSchedulePriority(item.priority);
    const hasTime = height >= 48 && !shell;
    const flag = priority === 3 && <Flag className="magic-event__priority" size={11} fill="currentColor" aria-hidden="true" />;
    const place = {
        // A 1px inset on each end leaves a hairline gap between back-to-back blocks.
        top: top + 1,
        height: height - 2,
        '--event-lane-left': `${(lane.laneIndex / lane.laneCount) * 100}%`,
        '--event-lane-width': `${100 / lane.laneCount}%`,
    };
    const classes = [
        'magic-event',
        schedulePriorityClass(priority),
        height < 48 && 'is-short',
        shell && 'is-shell',
        nested && 'is-nested',
        lane.laneCount > 1 && 'is-narrow',
        itemEnd(item) <= now && 'is-past',
        done && 'is-done',
        action && 'has-action',
        className,
    ].filter(Boolean).join(' ');
    return (
        <>
            <button
                type="button"
                title={`${item.title}, ${rangeLabel(item)}, ${schedulePriorityLabel(priority)}`}
                aria-label={[
                    `${shell ? 'Flexible shell' : nested ? 'Nested event' : 'Event'} ${item.title}`,
                    rangeLabel(item),
                    priority !== 2 && schedulePriorityLabel(priority),
                    rank && `number ${rank} of today’s top 3`,
                    done && 'done',
                ].filter(Boolean).join(', ')}
                className={classes}
                style={{
                    ...place,
                    // As many title lines as fit above the time.
                    '--lines': shell ? 1 : Math.max(1, Math.floor((height - 28) / 17)),
                    '--energy': scheduleEnergyColor(item.color),
                }}
                {...props}
            >
                <span className="magic-event__header">
                    {rank && <span className="magic-event__rank" aria-hidden="true">{rank}</span>}
                    <span className="magic-event__title">{item.title}</span>
                    {!hasTime && flag}
                </span>
                {hasTime && (
                    <span className="magic-event__time">
                        <span className="magic-event__range">{rangeLabel(item)}</span>
                        <span className="magic-event__start">{timeLabel(start)}</span>
                        {flag}
                    </span>
                )}
            </button>
            {action && <span className="magic-event__action" style={place}>{action}</span>}
        </>
    );
};

/**
 * One day of the calendar, shared by Plan and Today. `nowLine` is "solid" on
 * today and "ghost" on the days beside it, and `eventProps` returns what each
 * block needs from its page.
 */
export const DayColumn = ({ items, now, nowLine = null, eventProps, style, ...props }) => {
    const lanes = getScheduleOverlapLayout(items);
    const byId = new Map(items.map((item) => [String(item.id), item]));
    return (
        <div className="magic-day-column" style={{ '--hour-height': `${HOUR_HEIGHT}px`, ...style }} {...props}>
            {HOURS.map((hour) => <span key={hour} className="magic-hour-line" style={{ top: hour * HOUR_HEIGHT }} />)}
            {nowLine && (
                <div
                    className={`magic-current-time${nowLine === 'ghost' ? ' is-ghost' : ''}`}
                    style={{ top: offsetOf(minuteOfDay(now)) }}
                    aria-hidden="true"
                />
            )}
            {items.map((item) => (
                <EventBlock
                    key={item.id ?? `${itemStart(item).toISOString()}-${item.title}`}
                    item={item}
                    parent={byId.get(String(parentId(item)))}
                    lane={lanes[String(item.id)]}
                    now={now}
                    {...eventProps(item)}
                />
            ))}
        </div>
    );
};
