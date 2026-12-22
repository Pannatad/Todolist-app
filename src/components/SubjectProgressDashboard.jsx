import { Archive, ChevronDown, ChevronRight } from 'lucide-react';
import { DASHBOARD_SORT_OPTIONS, formatStudyTime, getLastStudiedLabel } from './learningTrackerUtils';

/** Every path on a band of the same length, so they can be read against each other. */
const SubjectProgressDashboard = ({
    subjects,
    categories,
    selectedCategory,
    onCategoryChange,
    sortMode,
    onSortModeChange,
    showArchived,
    onShowArchivedChange,
    onOpenSubject,
}) => (
    <section aria-labelledby="learning-progress-heading">
        <header className="section-head">
            <h2 id="learning-progress-heading">By path</h2>
            <div className="learning-tools">
                <label className="pill-select">
                    <span className="sr-only">Sort subjects</span>
                    <select value={sortMode} onChange={(event) => onSortModeChange(event.target.value)}>
                        {DASHBOARD_SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                    <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" />
                </label>
                {categories.length > 1 && (
                    <label className="pill-select">
                        <span className="sr-only">Filter by category</span>
                        <select value={selectedCategory} onChange={(event) => onCategoryChange(event.target.value)}>
                            <option value="all">All categories</option>
                            {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                        </select>
                        <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" />
                    </label>
                )}
                <button type="button" className="learning-tool" aria-pressed={showArchived} onClick={() => onShowArchivedChange(!showArchived)}
                    aria-label="Show archived" title={showArchived ? 'Hide archived' : 'Show archived'}>
                    <Archive size={17} aria-hidden="true" />
                </button>
            </div>
        </header>

        {subjects.length === 0 ? <p className="learning-quiet">Add a path with topics to compare progress here.</p> : (
            <ul className="learning-bands" role="list">
                {subjects.map((subject) => {
                    const share = (count) => (subject.topicCount ? (count / subject.topicCount) * 100 : 0);
                    return (
                        <li key={subject.id}>
                            <button type="button" className={`learning-band${subject.archived ? ' is-archived' : ''}`} data-tone={subject.color || 'purple'} onClick={() => onOpenSubject(subject.id)}>
                                <span className="learning-band__head">
                                    <strong>{subject.name}</strong>
                                    <span>{subject.archived ? 'Archived' : getLastStudiedLabel(subject.lastStudiedAt)}</span>
                                    <b>{subject.progress}%</b>
                                    <ChevronRight size={16} aria-hidden="true" />
                                </span>
                                <span className="learning-band__track" aria-hidden="true">
                                    <span style={{ width: `${share(subject.completedCount)}%` }} />
                                    <span className="is-started" style={{ width: `${share(subject.inProgressCount)}%` }} />
                                </span>
                                <span className="learning-band__meta">
                                    {subject.topicCount > 0 ? <span>{subject.completedCount} of {subject.topicCount} topics done</span> : <span>No topics yet</span>}
                                    {subject.inProgressCount > 0 && <span>{subject.inProgressCount} started</span>}
                                    <span>{formatStudyTime(subject.studiedTime)}{subject.plannedTime > 0 ? ` of ${formatStudyTime(subject.plannedTime)}` : ''} studied</span>
                                    {subject.nextTopic && <span>Next, {subject.nextTopic}</span>}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        )}
    </section>
);

export default SubjectProgressDashboard;
