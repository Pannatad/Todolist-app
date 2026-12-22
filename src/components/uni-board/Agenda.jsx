import { Fragment, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { DateLeaf } from '../../ui';
import { AGENDA_KIND_OPTIONS, AGENDA_RANGE_OPTIONS } from './constants';
import {
  dayOffset,
  filterAgendaGroups,
  formatDayTitle,
  formatRelativeDay,
  formatTime,
  getDayUrgency,
  getItemKind,
  getItemNotes,
  isEndOfDay,
} from './formatters';
import { KindMeta, SectionHeading } from './SectionHeading';

const notesIdFor = (itemKey) => `uni-agenda-notes-${String(itemKey).replace(/[^a-z0-9_-]/gi, '-')}`;

const getNotesText = (item) => {
  const notes = getItemNotes(item);
  return typeof notes === 'string' ? notes.trim() : notes ? String(notes) : '';
};

export const AgendaItemRow = ({ item, onSelect, isNotesOpen, onToggleNotes }) => {
  const showTime = item.occursAt && !isEndOfDay(item.occursAt);
  const notesId = notesIdFor(item.key);
  const notes = getNotesText(item);

  return (
    <div className={`uni-entry${item.completed ? ' is-complete' : ''}`}>
      <button type="button" className="uni-entry__open" onClick={() => onSelect(item)}>
        <span className="uni-copy">
          <strong>{item.title}</strong>
          <KindMeta kind={getItemKind(item)} detail={item.subject || 'University'} />
        </span>
        <span className="uni-entry__time">{!item.occursAt ? 'Any time' : showTime ? formatTime(item.occursAt) : 'Due'}</span>
      </button>
      {notes && (
        <button
          type="button"
          className="uni-entry__toggle"
          aria-label={`${isNotesOpen ? 'Hide' : 'Show'} notes for ${item.title}`}
          aria-expanded={isNotesOpen}
          aria-controls={notesId}
          onClick={() => onToggleNotes(item.key)}
        >
          <ChevronDown size={18} aria-hidden="true" />
        </button>
      )}
      {isNotesOpen && <p id={notesId} className="uni-entry__notes">{notes}</p>}
    </div>
  );
};

/** What is due, as calendar pages resting on one band. Empty days stretch it. */
const Agenda = ({
  groups,
  onSelect,
  isLoading,
  now,
  range = '14',
  onRangeChange = () => {},
  kind = 'all',
  onKindChange = () => {},
}) => {
  const [expandedNotes, setExpandedNotes] = useState(() => new Set());
  const visibleGroups = filterAgendaGroups(groups, kind);
  const kindLabel = AGENDA_KIND_OPTIONS.find((option) => option.id === kind)?.label;

  const toggleNotes = (itemKey) => {
    setExpandedNotes((current) => {
      const next = new Set(current);
      if (next.has(itemKey)) next.delete(itemKey);
      else next.add(itemKey);
      return next;
    });
  };

  return (
    <section className="uni-agenda" aria-labelledby="uni-board-agenda-title">
      <SectionHeading id="uni-board-agenda-title" title="Agenda">
        <div className="uni-agenda__filters">
          <label className="pill-select">
            <span className="sr-only">Show type</span>
            <select value={kind} onChange={(event) => onKindChange(event.target.value)}>
              {AGENDA_KIND_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
            <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" />
          </label>
          <label className="pill-select">
            <span className="sr-only">Show upcoming</span>
            <select value={range} onChange={(event) => onRangeChange(event.target.value)}>
              {AGENDA_RANGE_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.id === 'all' ? 'All upcoming' : `Next ${option.label}`}</option>)}
            </select>
            <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" />
          </label>
        </div>
      </SectionHeading>
      {isLoading ? <div className="uni-board-skeleton-list" aria-label="Loading agenda">{[1, 2, 3].map((row) => <span key={row} className="uni-board-skeleton-row" />)}</div> : visibleGroups.length > 0 ? (
        <ol className="day-band on-band" role="list">
          {visibleGroups.map((group, index) => {
            const empty = index ? dayOffset(group.date, visibleGroups[index - 1].date) - 1 : 0;
            return (
              <Fragment key={group.dateKey}>
                {empty > 0 && (
                  <li className="day-band__gap" style={{ '--empty': Math.min(empty, 7) }}>
                    {kind === 'all' && empty > 1 ? `Nothing due for ${empty} days` : null}
                  </li>
                )}
                <li className="day-band__day">
                  <DateLeaf date={group.date} />
                  <div className="day-band__body">
                    <h3 className="day-band__title">
                      {formatDayTitle(group.date)}
                      <span className={`is-${getDayUrgency(group.date, now)}`}>{formatRelativeDay(group.date, now)}</span>
                    </h3>
                    {group.items.map((item) => (
                      <AgendaItemRow
                        key={item.key}
                        item={item}
                        onSelect={onSelect}
                        isNotesOpen={expandedNotes.has(item.key)}
                        onToggleNotes={toggleNotes}
                      />
                    ))}
                  </div>
                </li>
              </Fragment>
            );
          })}
        </ol>
      ) : (
        <p className="uni-quiet">
          {kind === 'all' ? 'Nothing due in this range.' : `No ${kindLabel.toLowerCase()} in this range.`}
        </p>
      )}
    </section>
  );
};

export default Agenda;
