import { dateOfKey } from '../../utils/calendarGrid';
import DayPicker from './DayPicker';
import FoldRow from './FoldRow';

/** An optional date as a settings row that opens its calendar in place. */
const DateRow = ({ label, value, onChange, min = '', empty = 'Never' }) => (
    <FoldRow label={label} isSet={Boolean(value)}
        value={value ? dateOfKey(value).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : empty}>
        {(close) => (
            <>
                <DayPicker label={label} value={value} min={min} startOpen onChange={onChange} />
                {value && <button type="button" className="date-row__clear" onClick={() => { onChange(''); close(); }}>{empty}</button>}
            </>
        )}
    </FoldRow>
);

export default DateRow;
