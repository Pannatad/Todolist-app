import './deadline-countdown.css';

export default function DeadlineCountdown({ countdown, deadline }) {
    if (!countdown) return null;
    if (countdown.overdue) return <span className="day-overdue">Overdue</span>;

    const { value, unit } = countdown;
    return (
        <span className={`day-countdown is-${unit}`} title={`Due ${deadline}`}>
            <strong>{value}</strong>
            {unit === 'hrs' && <small aria-hidden="true">hr</small>}
            <span className="sr-only"> {unit === 'days' ? (value === 1 ? 'day' : 'days') : 'hours'} left</span>
        </span>
    );
}
