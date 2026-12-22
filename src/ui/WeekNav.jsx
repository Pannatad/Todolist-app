import { ChevronLeft, ChevronRight } from 'lucide-react';

/** The week on show and the way to its neighbors. `onToday` appears once you have left. */
export const WeekNav = ({ label, onMove, onToday = null }) => (
  <div className="week-nav" role="group" aria-label="Week">
    <h2>{label}</h2>
    {onToday && <button type="button" className="ui-text-button" onClick={onToday}>Today</button>}
    <button type="button" className="ui-round-button" onClick={() => onMove(-1)} aria-label="Previous week"><ChevronLeft size={20} aria-hidden="true" /></button>
    <button type="button" className="ui-round-button" onClick={() => onMove(1)} aria-label="Next week"><ChevronRight size={20} aria-hidden="true" /></button>
  </div>
);

export default WeekNav;
