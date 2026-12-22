import { getKindLabel, getKindTone } from './constants';

// Plain section title with an optional quiet count and controls on its right.
export const SectionHeading = ({ id, title, count, children }) => (
  <header className="section-head">
    <h2 id={id}>
      {title}
      {count !== undefined && <span className="uni-count">{count}</span>}
    </h2>
    {children}
  </header>
);

// "● Exam · Linear Algebra": a small colored dot is the only color on the row.
export const KindMeta = ({ kind, detail }) => (
  <span className="uni-meta">
    <span className="tone-dot" data-tone={getKindTone(kind)} aria-hidden="true" />
    {getKindLabel(kind)}
    {detail && <span>{detail}</span>}
  </span>
);
