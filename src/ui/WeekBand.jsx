/**
 * A week on one band, with the chosen day resting on a raised piece that glides.
 * Each day: { key, weekday, label, today, future, content }.
 */
export const WeekBand = ({ days, selected, onSelect, label }) => (
  <div className="week-band" role="group" aria-label={label} style={{ '--index': selected, '--count': days.length }}>
    {selected >= 0 && <span className="week-band__lens sun-raised" aria-hidden="true" />}
    {days.map((day, index) => (
      <button key={day.key} type="button" aria-pressed={index === selected} aria-current={day.today ? 'date' : undefined}
        aria-label={day.label} className={`week-band__day${day.future ? ' is-future' : ''}`} onClick={() => onSelect(index)}>
        <span className="week-band__weekday">{day.weekday}</span>
        {day.content}
      </button>
    ))}
  </div>
);

export default WeekBand;
