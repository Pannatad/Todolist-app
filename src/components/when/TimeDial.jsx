import { useEffect, useMemo, useRef, useState } from 'react';
import { motion as Motion, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { DAY_MINUTES, angleOfMinute, minuteAtPoint, pointAt, sectorPath } from '../../utils/dayDial';
import { clampLength, clockLabel, lengthLabel, snapMinute, turnBetween, wrapMinute } from '../../utils/clockTime';

const SIZE = 240;
const CENTER = SIZE / 2;
const BAND = { inner: 67, outer: 95 };
const ARC = { inner: 70.5, outer: 91.5 };
const LABELS = 110;
const KNOB = 104;
const QUARTER = 15;
const SPRING = { stiffness: 620, damping: 46, mass: 0.7 };

const arcPath = (from, length, arc = ARC) => sectorPath({
    from: angleOfMinute(from), to: angleOfMinute(from + length), center: CENTER, ...arc, corner: 3.2, gap: 0,
});

const TICKS = Array.from({ length: 24 }, (_, hour) => {
    const from = pointAt(98, angleOfMinute(hour * 60), CENTER);
    const to = pointAt(hour % 3 ? 99.5 : 101, angleOfMinute(hour * 60), CENTER);
    return { key: hour, x1: from.x, y1: from.y, x2: to.x, y2: to.y };
});

const HOURS = Array.from({ length: 8 }, (_, index) => {
    const minute = index * 180;
    const numeral = new Date(2000, 0, 1, index * 3).toLocaleTimeString([], { hour: 'numeric' }).replace(/\s?[AP]M$/i, '');
    return { minute, label: index === 0 ? 'Midnight' : index === 4 ? 'Noon' : numeral, place: pointAt(LABELS, angleOfMinute(minute), CENTER) };
});

const minutesInto = (from, minute) => wrapMinute(minute - from);

/**
 * When something happens, as one block on the day's dial. Drag the block to
 * move it, drag the dot past its end to change how long it lasts, press an open
 * hour to move it there, or draw a new stretch with the mouse. Other events
 * show where they fall. The time fields beside it do the same for keyboards and
 * screen readers, so the dial itself is hidden from them.
 *
 * With no length it shows a moment instead, such as when a task is due: a hand
 * that goes wherever the ring is pressed and follows the drag.
 */
const TimeDial = ({ start, length, color, busy, nowMinute = null, onChange }) => {
    const moment = length === 0;
    const rootRef = useRef(null);
    const drag = useRef(null);
    const tap = useRef(null);
    const still = useReducedMotion();
    const [mode, setMode] = useState(null);
    const [hover, setHover] = useState(null);

    // The drawn block follows the chosen one on a spring, always the short way
    // round, so `turn` keeps counting past midnight instead of jumping back.
    const turn = useRef(start);
    const from = useSpring(start, SPRING);
    const span = useSpring(length, SPRING);
    useEffect(() => {
        turn.current += turnBetween(turn.current, start);
        if (still) { from.jump(turn.current); span.jump(length); } else { from.set(turn.current); span.set(length); }
    }, [start, length, still, from, span]);

    const block = useTransform([from, span], ([at, minutes]) => arcPath(at, Math.max(QUARTER / 2, minutes)));
    const edge = useTransform([from, span], ([at, minutes]) => (angleOfMinute(at + minutes) * 180) / Math.PI);
    // The face is lit from the block, as if it were the sun.
    const sunX = useTransform([from, span], ([at, minutes]) => pointAt(1, angleOfMinute(at + minutes / 2)).x);
    const sunY = useTransform([from, span], ([at, minutes]) => pointAt(1, angleOfMinute(at + minutes / 2)).y);

    // A block fits against its neighbors: it starts where one ends, or ends where one starts.
    const starts = useMemo(() => busy.map(({ from: at }) => at), [busy]);
    const ends = useMemo(() => busy.map(({ to }) => wrapMinute(to)), [busy]);

    const read = ({ clientX, clientY, coarse }) => {
        const box = rootRef.current.getBoundingClientRect();
        const scale = SIZE / box.width;
        const dx = (clientX - box.left) * scale - CENTER;
        const dy = (clientY - box.top) * scale - CENTER;
        const minute = minuteAtPoint(dx, dy, 1);
        const radius = Math.hypot(dx, dy);
        const knob = pointAt(KNOB, angleOfMinute(start + length));
        const slack = Math.max(0, (coarse ? 50 : 24) - length) / (moment ? 1 : 2);
        let zone = null;
        if (Math.hypot(dx - knob.x, dy - knob.y) < (coarse ? 20 : 11)) zone = moment ? 'move' : 'end';
        else if (radius > BAND.inner - 5 && radius < BAND.outer + (coarse ? 10 : 6)) {
            zone = minutesInto(start - slack, minute) <= length + slack * 2 ? 'move' : 'open';
        }
        return { minute, zone };
    };

    // On a touch screen only the block and its dot hold on to the finger, so the
    // rest of the dial still scrolls the sheet.
    const readRef = useRef(read);
    useEffect(() => { readRef.current = read; });
    useEffect(() => {
        const root = rootRef.current;
        const hold = (event) => {
            if (event.touches.length !== 1) return;
            const { clientX, clientY } = event.touches[0];
            const { zone } = readRef.current({ clientX, clientY, coarse: true });
            if (zone === 'move' || zone === 'end') event.preventDefault();
        };
        root.addEventListener('touchstart', hold, { passive: false });
        return () => root.removeEventListener('touchstart', hold);
    }, []);

    // A block covers the quarter it is dropped on; a hand goes to the nearest one.
    const slotAt = (minute) => (moment ? snapMinute(minute) : Math.floor(minute / QUARTER) * QUARTER);
    const startAt = (minute) => onChange({ start: slotAt(minute) });

    const onPointerDown = (event) => {
        tap.current = null;
        if (event.button !== 0) return;
        const coarse = event.pointerType !== 'mouse';
        const { minute, zone } = read({ clientX: event.clientX, clientY: event.clientY, coarse });
        if (!zone) return;
        if (zone === 'open' && coarse) {
            tap.current = true;
            return;
        }
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setHover(null);
        if (zone === 'open' && moment) {
            // The hand jumps under the pointer and the drag goes on from there.
            const at = snapMinute(minute);
            onChange({ start: at });
            drag.current = { zone: 'move', last: minute, travel: 0, origin: minute, start: minute, length, moved: true };
            setMode('move');
            return;
        }
        // A block keeps the spot it was picked up by; a hand points at the pointer.
        drag.current = { zone, last: minute, travel: 0, origin: minute, start: moment ? minute : start, length };
        setMode(zone === 'open' ? 'draw' : zone);
    };

    const onPointerMove = (event) => {
        const current = drag.current;
        const coarse = event.pointerType !== 'mouse';
        const { minute, zone } = read({ clientX: event.clientX, clientY: event.clientY, coarse });
        if (!current) {
            if (!coarse) setHover(zone ? { zone, at: slotAt(minute) } : null);
            return;
        }
        current.travel += turnBetween(current.last, minute);
        current.last = minute;
        if (current.zone === 'move') {
            // Picking up a hand must not nudge it.
            if (moment && !current.moved && Math.abs(current.travel) < 5) return;
            current.moved = true;
            const near = [...ends, ...starts.map((at) => wrapMinute(at - current.length))];
            onChange({ start: snapMinute(current.start + current.travel, near) });
        } else if (current.zone === 'end') {
            const wanted = current.length + current.travel;
            const end = snapMinute(current.start + wanted, starts);
            onChange({ length: clampLength(Math.max(QUARTER, wanted + turnBetween(wrapMinute(current.start + wanted), end))) });
        } else if (Math.abs(current.travel) > QUARTER / 2) {
            const first = Math.min(current.origin, current.origin + current.travel);
            const last = Math.max(current.origin, current.origin + current.travel);
            const begin = Math.floor(first / QUARTER) * QUARTER;
            current.drawn = true;
            onChange({ start: wrapMinute(begin), length: clampLength(Math.max(QUARTER, Math.ceil(last / QUARTER) * QUARTER - begin)) });
        }
    };

    const endDrag = (event) => {
        const current = drag.current;
        if (!current) return;
        drag.current = null;
        setMode(null);
        if (event.type === 'pointerup' && current.zone === 'open' && !current.drawn) startAt(current.origin);
    };

    const onClick = (event) => {
        if (!tap.current) return;
        tap.current = null;
        const { minute, zone } = read({ clientX: event.clientX, clientY: event.clientY, coarse: true });
        if (zone === 'open') startAt(minute);
    };

    const end = wrapMinute(start + length);
    const face = moment ? { eyebrow: 'Due', title: clockLabel(hover?.zone === 'open' ? hover.at : start) }
        : mode === 'end' ? { eyebrow: 'Ends', title: clockLabel(end), meta: lengthLabel(length) }
        : mode ? { eyebrow: 'Starts', title: clockLabel(start), meta: lengthLabel(length) }
            : hover?.zone === 'open' ? { eyebrow: 'Move to', title: clockLabel(hover.at) }
                : { title: lengthLabel(length) };

    return (
        <Motion.div ref={rootRef} className="time-dial" aria-hidden="true" data-moment={moment || undefined} data-mode={mode || undefined} data-zone={hover?.zone}
            style={{ '--sun-x': sunX, '--sun-y': sunY, '--block': color }}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
            onPointerLeave={() => setHover(null)} onClick={onClick}>
            <span className="time-dial__band" />
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`}>
                {TICKS.map(({ key, ...line }) => <line key={key} className="time-dial__tick" {...line} />)}
                {HOURS.map(({ minute, label, place }) => (
                    <text key={minute} x={place.x} y={place.y} textAnchor="middle"
                        className={Math.abs(turnBetween(end, minute)) < (minute % (DAY_MINUTES / 2) ? 26 : 62) ? 'is-hidden' : undefined}>{label}</text>
                ))}
                {busy.map(({ key, from: at, to, color: tone }) => <path key={key} className="time-dial__busy" fill={tone} d={arcPath(at, Math.max(QUARTER, to - at))} />)}
                {hover?.zone === 'open' && !moment && <path className="time-dial__ghost" d={arcPath(hover.at, length)} />}
                {hover?.zone === 'open' && moment && (
                    <line className="time-dial__ghost-hand" x1={CENTER} x2={CENTER} y1={CENTER - ARC.inner} y2={CENTER - KNOB}
                        transform={`rotate(${(angleOfMinute(hover.at) * 180) / Math.PI} ${CENTER} ${CENTER})`} />
                )}
                {nowMinute !== null && (
                    <line className="time-dial__now" x1={CENTER} x2={CENTER} y1={CENTER - BAND.inner} y2={CENTER - BAND.outer}
                        transform={`rotate(${(angleOfMinute(nowMinute) * 180) / Math.PI} ${CENTER} ${CENTER})`} />
                )}
                {!moment && <Motion.path className="time-dial__block" d={block} />}
                <Motion.g className="time-dial__knob" style={{ rotate: edge, transformBox: 'view-box', transformOrigin: 'center' }}>
                    {moment && <line className="time-dial__hand-edge" x1={CENTER} x2={CENTER} y1={CENTER - BAND.inner} y2={CENTER - BAND.outer} />}
                    <line x1={CENTER} x2={CENTER} y1={CENTER - (moment ? BAND.inner + 1 : ARC.outer)} y2={CENTER - KNOB} />
                    <circle cx={CENTER} cy={CENTER - KNOB} r="5.5" />
                </Motion.g>
            </svg>
            <span className="time-dial__face sun-raised">
                {face.eyebrow && <span className="time-dial__eyebrow">{face.eyebrow}</span>}
                <strong>{face.title}</strong>
                {face.meta && <span className="time-dial__meta">{face.meta}</span>}
            </span>
        </Motion.div>
    );
};

export default TimeDial;
