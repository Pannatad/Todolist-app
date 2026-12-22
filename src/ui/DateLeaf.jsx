/** A date as a page torn from the calendar. Without a date the page is blank. */
export const DateLeaf = ({ date, late = false, className = '' }) => (
  <span className={`date-leaf sun-raised${late ? ' is-late' : ''}${date ? '' : ' is-blank'} ${className}`.trim()} aria-hidden="true">
    {date && (
      <>
        <span className="date-leaf__month">{date.toLocaleDateString([], { month: 'short' })}</span>
        <span className="date-leaf__day">{date.getDate()}</span>
      </>
    )}
  </span>
);

export default DateLeaf;
