import { useState } from 'react';
import { ProgressDial } from '../../ui';
import { getKindLabel, getKindTone } from './constants';
import { dayOffset, formatDateTime, formatRelativeDay, formatShortDate, getItemKind, isEndOfDay } from './formatters';
import { SectionHeading } from './SectionHeading';

const SHOWN = 3;
// The ring starts closing a month out and is whole on the day itself.
const HORIZON_DAYS = 30;

/** Exams and key deadlines as countdowns: days left on the face, the ring closing in. */
const Milestones = ({ items, onSelect, now }) => {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? items : items.slice(0, SHOWN);

  return (
    <section className="uni-milestones" aria-labelledby="uni-board-milestones-title">
      <SectionHeading id="uni-board-milestones-title" title="Milestones">
        {items.length > SHOWN && (
          <button type="button" className="uni-link-button" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `All ${items.length}`}</button>
        )}
      </SectionHeading>
      {items.length > 0 ? (
        <ol className="uni-milestones__list" role="list">
          {visible.map((item) => {
            const days = Math.max(0, dayOffset(item.occursAt, now) ?? 0);
            const kind = getItemKind(item);
            return (
              <li key={item.key}>
                <button type="button" className="uni-milestone" onClick={() => onSelect(item)}>
                  <ProgressDial value={Math.max(0.04, 1 - days / HORIZON_DAYS)} tone={getKindTone(kind)}>{days}</ProgressDial>
                  <span className="uni-copy">
                    <strong>{item.title}</strong>
                    <span className="uni-meta">{getKindLabel(kind)} {formatRelativeDay(item.occursAt, now).toLowerCase()}</span>
                    <span className="uni-meta">{isEndOfDay(item.occursAt) ? formatShortDate(item.occursAt) : formatDateTime(item.occursAt).replace(' · ', ', ')}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : <p className="uni-quiet">Exams and key deadlines show up here.</p>}
    </section>
  );
};

export default Milestones;
