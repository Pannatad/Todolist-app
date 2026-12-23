import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { toLocalDateKey } from '../../utils/scheduleOccurrences';
import { dateOfKey, monthWeeks, shiftDays, shiftMonths, weekDays } from '../../utils/calendarGrid';

const SWIPE = 44;
const KEY_STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

const monthLabel = (key) => dateOfKey(key).toLocaleDateString([], { month: 'long', year: 'numeric' });
const dayLabel = (key) => dateOfKey(key).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/**
 * A date as a week you can tap, which unfolds into its month. `value` and `min`
 * are YYYY-MM-DD keys. `loadFor(key)` returns the day's energy split, so a full
 * day is easy to tell from a free one.
 */
const DayPicker = ({ value, onChange, min = '', loadFor = null, label = 'Date', startOpen = false }) => {
    const today = toLocalDateKey(new Date());
    const home = value || (min > today ? min : today);
    const [open, setOpen] = useState(startOpen);
    // The day whose week and month are on show, and which way they came in.
    const [view, setView] = useState({ anchor: home, page: 0, from: 0 });
    const [seen, setSeen] = useState(value);
    const gridRef = useRef(null);
    const focusDay = useRef(false);
    const swipe = useRef(null);

    if (value !== seen) {
        setSeen(value);
        if (value) setView((current) => ({ ...current, anchor: value }));
    }

    useEffect(() => {
        if (!focusDay.current) return;
        focusDay.current = false;
        gridRef.current?.querySelector('[data-stop]')?.focus();
    }, [value]);

    const weeks = useMemo(() => monthWeeks(view.anchor), [view.anchor]);
    const month = view.anchor.slice(0, 7);
    const allowed = (key) => !min || key >= min;
    // One day takes the Tab key: the chosen one when it is on show.
    const shown = useMemo(() => (open ? weeks.flat() : weekDays(view.anchor)), [open, weeks, view.anchor]);
    const loads = useMemo(() => (loadFor ? new Map(shown.map((key) => [key, loadFor(key)])) : null), [shown, loadFor]);
    const stop = [value, today, ...shown].find((key) => key && shown.includes(key) && allowed(key));

    const move = (step) => setView(({ anchor, page }) => ({
        anchor: open ? shiftMonths(`${anchor.slice(0, 7)}-01`, step) : shiftDays(anchor, step * 7),
        page: page + 1,
        from: step,
    }));

    const choose = (key) => {
        if (!allowed(key)) return;
        onChange(key);
        setView((current) => ({ ...current, anchor: key }));
        if (!startOpen) setOpen(false);
    };

    const goToday = () => {
        choose(today);
        setView(({ page }) => ({ anchor: today, page: page + 1, from: today < view.anchor ? -1 : 1 }));
    };

    const onKeyDown = (event, key) => {
        const next = event.key in KEY_STEPS ? shiftDays(key, KEY_STEPS[event.key])
            : event.key === 'PageUp' ? shiftMonths(key, -1)
                : event.key === 'PageDown' ? shiftMonths(key, 1) : null;
        if (!next) return;
        event.preventDefault();
        if (!allowed(next)) return;
        focusDay.current = true;
        onChange(next);
    };

    const unit = open ? 'month' : 'week';
    return (
        <div className="day-picker" role="group" aria-label={label}>
            <div className="day-picker__head">
                <button type="button" className="day-picker__month" aria-expanded={open} onClick={() => setOpen((current) => !current)}
                    aria-label={`${monthLabel(view.anchor)}, ${open ? 'show one week' : 'show the whole month'}`}>
                    <span>{monthLabel(view.anchor)}</span>
                    <ChevronDown size={16} strokeWidth={2.4} aria-hidden="true" />
                </button>
                {allowed(today) && !shown.includes(today) && (
                    <button type="button" className="day-picker__today" onClick={goToday}>Today</button>
                )}
                <button type="button" className="ui-round-button" onClick={() => move(-1)} aria-label={`Previous ${unit}`}><ChevronLeft size={20} aria-hidden="true" /></button>
                <button type="button" className="ui-round-button" onClick={() => move(1)} aria-label={`Next ${unit}`}><ChevronRight size={20} aria-hidden="true" /></button>
            </div>
            <div className="day-picker__band"
                onTouchStart={(event) => { swipe.current = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null; }}
                onTouchEnd={(event) => {
                    const start = swipe.current;
                    swipe.current = null;
                    if (!start) return;
                    const dx = event.changedTouches[0].clientX - start.x;
                    const dy = event.changedTouches[0].clientY - start.y;
                    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
                }}>
                <div className="day-picker__weekdays" aria-hidden="true">
                    {weeks[0].map((key) => <span key={key}>{dateOfKey(key).toLocaleDateString([], { weekday: 'short' })}</span>)}
                </div>
                <div key={view.page} ref={gridRef} className="day-picker__weeks" data-from={view.from < 0 ? 'left' : view.from > 0 ? 'right' : undefined}>
                    {weeks.map((week) => {
                        const visible = open || week.includes(view.anchor);
                        const index = week.indexOf(value);
                        return (
                            <div key={week[0]} className={`day-picker__week${visible ? '' : ' is-folded'}`} inert={!visible}>
                                <div className="day-picker__days">
                                    {index >= 0 && <i className="day-picker__lens" style={{ '--index': index }} aria-hidden="true" />}
                                    {week.map((key) => (
                                        <button key={key} type="button" tabIndex={key === stop ? 0 : -1} data-stop={key === stop || undefined}
                                            className={`day-picker__day${open && !key.startsWith(month) ? ' is-outside' : ''}`}
                                            aria-pressed={key === value} aria-current={key === today ? 'date' : undefined} aria-label={dayLabel(key)}
                                            disabled={!allowed(key)} onClick={() => choose(key)} onKeyDown={(event) => onKeyDown(event, key)}>
                                            <span>{dateOfKey(key).getDate()}</span>
                                            {loads && (
                                                <span className="day-picker__load" aria-hidden="true">
                                                    {loads.get(key)?.map(({ id, minutes }) => <i key={id} style={{ flexGrow: minutes, background: `var(--energy-${id})` }} />)}
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default DayPicker;
