import { Archive, ArchiveRestore, Edit2, Pin, Trash2 } from 'lucide-react';
import { confirmAction } from '../utils/confirm';
import { ProgressDial, RowMenu } from '../ui';
import { describeTarget, formatStudyTime } from './learningTrackerUtils';

/** One path as a dial: how much is done on the face, what comes next beside it. */
const LearningPathCard = ({ path, subject, isPinned = false, onClick, onEdit, onDelete, onArchive, onRestore, onTogglePin }) => {
    const finished = subject.topicCount > 0 && subject.progress === 100;
    const target = finished ? null : describeTarget(path.target_completion_date);
    const next = subject.topicCount === 0 ? 'No topics yet' : finished ? 'All topics done' : `Next, ${subject.nextTopic}`;

    return (
        <article className={`path-row${path.archived ? ' is-archived' : ''}`}>
            <button type="button" className="path-row__open" onClick={onClick}>
                <ProgressDial value={subject.progress / 100} tone={path.color || 'purple'}>
                    <span>{subject.progress}<small>%</small></span>
                </ProgressDial>
                <span className="path-row__copy">
                    <strong>
                        {path.name}
                        {isPinned && <Pin size={12} fill="currentColor" aria-label="Pinned" />}
                    </strong>
                    <span className="path-row__next">{next}</span>
                    <span className="path-row__meta">
                        {subject.topicCount > 0 && <span>{subject.completedCount} of {subject.topicCount} topics</span>}
                        {subject.studiedTime > 0 && <span>{formatStudyTime(subject.studiedTime)} studied</span>}
                        {target && <span className={target.late ? 'is-late' : undefined}>{target.text}</span>}
                        {path.category?.trim() && <span>{path.category}</span>}
                    </span>
                </span>
            </button>
            <RowMenu
                label={`Actions for ${path.name}`}
                items={[
                    { label: isPinned ? 'Unpin' : 'Pin', icon: Pin, onSelect: () => onTogglePin?.(path.id) },
                    { label: 'Edit', icon: Edit2, onSelect: () => onEdit(path) },
                    path.archived
                        ? { label: 'Restore', icon: ArchiveRestore, onSelect: () => onRestore(path.id) }
                        : { label: 'Archive', icon: Archive, onSelect: () => onArchive(path.id) },
                    {
                        label: 'Delete',
                        icon: Trash2,
                        destructive: true,
                        onSelect: () => {
                            if (confirmAction('Delete this learning path and all its topics?')) onDelete(path.id);
                        },
                    },
                ]}
            />
        </article>
    );
};

export default LearningPathCard;
