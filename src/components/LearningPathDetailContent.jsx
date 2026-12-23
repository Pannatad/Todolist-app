import { useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import {
    ArrowUpDown,
    Calendar,
    ChevronRight,
    GripVertical,
    Lock,
    Plus,
    Search,
    Sparkles,
    Unlock,
} from 'lucide-react';
import { PageHeader, PlusGlyph, ProgressDial, RowMenu, SegmentedControl } from '../ui';
import AITopicGenerator from './AITopicGenerator';
import { describeTarget } from './learningTrackerUtils';
import { DAYS_SHORT, TOPIC_FILTERS } from './learningPathDetailUtils';
import TimetableEditor from './TimetableEditor';
import TopicModal from './TopicModal';

const TopicReorderItem = ({ topic, renderTopicRow }) => {
    const dragControls = useDragControls();
    return (
        <Reorder.Item as="div" value={topic} dragListener={false} dragControls={dragControls} className="learning-topic-item">
            {renderTopicRow(topic, (event) => dragControls.start(event))}
        </Reorder.Item>
    );
};

const LearningPathDetailContent = ({ view }) => {
    const {
        addResource,
        addTopicsBatch,
        canReorderTopics,
        completedCount,
        deleteResource,
        deleteTimeLog,
        deleteTopic,
        editingTopic,
        feedbackMessage,
        focusTopics,
        formatTime,
        getTopicVideoUrl,
        handleAddTopic,
        handleEditTopic,
        handleReorder,
        handleSaveTimetable,
        handleSaveTopic,
        handleToggleSequentialLock,
        isSequentialLocked,
        logTime,
        onBack,
        path,
        pathTopics,
        plannedTime,
        progress,
        renderTopicRow,
        reorderTopics,
        setEditingTopic,
        setShowAIGenerator,
        setShowTimetableEditor,
        setShowTopicModal,
        setTopicFilter,
        setTopicQuery,
        showAIGenerator,
        showTimetableEditor,
        showTopicModal,
        timetable,
        topicFilter,
        topicLibraryEntries,
        topicQuery,
        topicResources,
        topicTimeLogs,
        totalTime,
        visibleTopics,
    } = view;
    const [isReordering, setIsReordering] = useState(false);
    const target = progress === 100 ? null : describeTarget(path.target_completion_date);
    const reordering = isReordering && canReorderTopics && pathTopics.length > 1;

    return (
        <div className="learning-detail-content push-enter">
            <PageHeader
                title={path.name}
                subtitle={path.description || undefined}
                onBack={onBack}
                backLabel="Learning"
                showAccount={false}
                actions={(
                    <RowMenu
                        variant="bar"
                        icon={PlusGlyph}
                        label="Add topic"
                        text="Add topic"
                        items={[
                            { label: 'New Topic', icon: Plus, onSelect: handleAddTopic },
                            { label: 'Generate with the Agent', icon: Sparkles, onSelect: () => setShowAIGenerator(true) },
                        ]}
                    />
                )}
            />

            <div className="learning-sections">
                <div className="path-overview">
                    <ProgressDial value={progress / 100} tone={path.color || 'purple'}><span>{progress}<small>%</small></span></ProgressDial>
                    <div>
                        <p className="path-overview__done">{pathTopics.length > 0 ? `${completedCount} of ${pathTopics.length} topics done` : 'No topics yet'}</p>
                        <p>
                            <span>{formatTime(totalTime)}{plannedTime > 0 ? ` of ${formatTime(plannedTime)}` : ''} studied</span>
                            {target && <span className={target.late ? 'is-late' : undefined}>{target.text}</span>}
                        </p>
                        {timetable.length > 0 && (
                            <button type="button" onClick={() => setShowTimetableEditor(true)}>
                                {timetable.map((slot) => <span key={`${slot.day}-${slot.start}`}>{DAYS_SHORT[slot.day]} {slot.start} to {slot.end}</span>)}
                            </button>
                        )}
                    </div>
                </div>

                {focusTopics.length > 0 && (
                    <section aria-labelledby="path-focus-heading">
                        <header className="section-head"><h2 id="path-focus-heading">Focus</h2></header>
                        <div className="learning-continue">
                            {focusTopics.map((topic) => (
                                <button key={topic.id} type="button" className="sun-raised" onClick={() => handleEditTopic(topic)}>
                                    <span><strong>{topic.title}</strong></span>
                                    <ChevronRight size={18} aria-hidden="true" />
                                </button>
                            ))}
                        </div>
                    </section>
                )}

                <section aria-labelledby="path-topics-heading">
                    <header className="section-head learning-detail__topics-title">
                        <h2 id="path-topics-heading">Topics</h2>
                        {reordering ? (
                            <button type="button" className="ui-text-button" onClick={() => setIsReordering(false)}>Done</button>
                        ) : (
                        <RowMenu
                            label="Topic options"
                            items={[
                                { label: isSequentialLocked ? 'Unlock Order' : 'Lock Order', icon: isSequentialLocked ? Unlock : Lock, onSelect: handleToggleSequentialLock },
                                { label: timetable.length > 0 ? 'Edit Timetable' : 'Set Timetable', icon: Calendar, onSelect: () => setShowTimetableEditor(true) },
                                ...(pathTopics.length > 1 ? [
                                    { label: 'Reorder', icon: GripVertical, onSelect: () => { setTopicFilter('all'); setTopicQuery(''); setIsReordering(true); } },
                                    { label: 'Reverse Order', icon: ArrowUpDown, onSelect: () => reorderTopics(path.id, [...pathTopics].reverse().map((topic) => topic.id)) },
                                ] : []),
                            ]}
                        />
                        )}
                    </header>

                    {feedbackMessage && <p className="form-note is-error learning-detail__feedback">{feedbackMessage}</p>}

                    {pathTopics.length > 0 && !reordering && (
                        <div className="learning-tools learning-detail__tools">
                            <SegmentedControl
                                items={TOPIC_FILTERS.map((filter) => ({ id: filter.id, label: filter.label }))}
                                value={topicFilter}
                                onChange={setTopicFilter}
                                ariaLabel="Topic filter"
                                className="band-segments"
                            />
                            <label className="pill-search">
                                <Search size={16} aria-hidden="true" />
                                <input type="search" value={topicQuery} onChange={(event) => setTopicQuery(event.target.value)} placeholder="Search" aria-label="Search topics" />
                            </label>
                        </div>
                    )}

                    <div className={visibleTopics.length > 0 ? 'check-list' : undefined} data-tone={path.color || 'purple'}>
                        {pathTopics.length === 0 ? (
                            <div className="learning-empty">
                                <ProgressDial><Plus strokeWidth={2} /></ProgressDial>
                                <h3>No topics yet</h3>
                                <button type="button" onClick={handleAddTopic} className="ui-button ui-button--accent">New Topic</button>
                            </div>
                        ) : visibleTopics.length === 0 ? (
                            <p className="learning-quiet">No topics match.</p>
                        ) : reordering ? (
                            <Reorder.Group as="div" axis="y" values={visibleTopics} onReorder={handleReorder}>
                                {visibleTopics.map((topic) => (
                                    <TopicReorderItem key={topic.id} topic={topic} renderTopicRow={renderTopicRow} />
                                ))}
                            </Reorder.Group>
                        ) : (
                            visibleTopics.map((topic) => renderTopicRow(topic))
                        )}

                        {pathTopics.length > 0 && !reordering && (
                            <button type="button" onClick={handleAddTopic} className="check-list__add">
                                <span aria-hidden="true"><Plus size={16} strokeWidth={2.4} /></span>
                                New topic
                            </button>
                        )}
                    </div>
                </section>

                {topicLibraryEntries.length > 0 && (
                    <section aria-labelledby="path-notes-heading">
                        <header className="section-head"><h2 id="path-notes-heading">Notes and materials</h2></header>
                        <div className="path-notes">
                            {topicLibraryEntries.map((entry) => (
                                <button
                                    key={entry.id}
                                    type="button"
                                    onClick={() => {
                                        const selectedTopic = pathTopics.find((topic) => topic.id === entry.id);
                                        if (selectedTopic) handleEditTopic(selectedTopic);
                                    }}
                                >
                                    <strong>{entry.title}</strong>
                                    {entry.notes && <span className="path-notes__text">{entry.notes}</span>}
                                    <span className="path-row__meta">
                                        {entry.primaryVideoUrl && <span>Video</span>}
                                        {entry.resources.length > 0 && <span>{entry.resources.length} resource{entry.resources.length !== 1 ? 's' : ''}</span>}
                                        {entry.totalLoggedTime > 0 && <span>{formatTime(entry.totalLoggedTime)} studied</span>}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </section>
                )}
            </div>

            {/* Topic Modal */}
            <TopicModal
                isOpen={showTopicModal}
                onClose={() => { setShowTopicModal(false); setEditingTopic(null); }}
                onSave={handleSaveTopic}
                onDelete={deleteTopic}
                topic={editingTopic}
                pathId={path.id}
                resources={topicResources}
                timeLogs={topicTimeLogs}
                onAddResource={addResource}
                onDeleteResource={deleteResource}
                onLogTime={logTime}
                onDeleteTimeLog={deleteTimeLog}
                availablePrerequisites={pathTopics.filter((topic) => topic.id !== editingTopic?.id)}
                primaryVideoUrl={editingTopic ? getTopicVideoUrl(editingTopic) : ''}
            />

            {/* AI Topic Generator Modal */}
            <AITopicGenerator
                isOpen={showAIGenerator}
                onClose={() => setShowAIGenerator(false)}
                pathId={path.id}
                pathName={path.name}
                onAddTopics={addTopicsBatch}
            />

            {/* Timetable Editor Modal */}
            <TimetableEditor
                isOpen={showTimetableEditor}
                onClose={() => setShowTimetableEditor(false)}
                timetable={timetable}
                onSave={handleSaveTimetable}
            />
        </div>
    );
};

export default LearningPathDetailContent;
