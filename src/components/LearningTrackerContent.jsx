import { AnimatePresence, motion as Motion } from 'framer-motion';
import { Archive, ChevronRight, Minus, Plus, Search, Settings } from 'lucide-react';
import { BarButton, PageHeader, PlusGlyph, ProgressDial, SegmentedControl } from '../ui';
import LearningPathCard from './LearningPathCard';
import LearningPathModal from './LearningPathModal';
import SubjectProgressDashboard from './SubjectProgressDashboard';
import TimetableSummary from './TimetableSummary';

const LearningTrackerContent = ({
    activeCount,
    archiveLearningPath,
    canStart,
    dashboardCategories,
    dashboardCategory,
    dashboardShowArchived,
    dashboardSort,
    deleteLearningPath,
    editingPath,
    existingCategories,
    filteredDashboardSubjects,
    handleSavePath,
    handleTogglePinnedPath,
    inProgressTopics,
    isLoading,
    learningView,
    maxConcurrentPaths,
    paths,
    pinnedPathIds,
    searchQuery,
    restoreLearningPath,
    setCurrentPathId,
    setDashboardCategory,
    setDashboardShowArchived,
    setDashboardSort,
    setEditingPath,
    setLearningView,
    setMaxConcurrentPaths,
    setSearchQuery,
    setShowArchived,
    setShowPathModal,
    setShowSettings,
    showArchived,
    showPathModal,
    showSettings,
    subjects,
    summary,
}) => {
    const openNewPath = () => {
        if (!canStart) return;
        setEditingPath(null);
        setShowPathModal(true);
    };

    return (
        <div className="learning-screen">
            <PageHeader
                title="Learning"
                subtitle={summary}
                actions={(
                    <>
                        <BarButton icon={Settings} label="Learning settings" aria-expanded={showSettings} onClick={() => setShowSettings(!showSettings)} />
                        <BarButton icon={PlusGlyph} tone="primary" label="New path" text="New path" disabled={!canStart} onClick={openNewPath} />
                    </>
                )}
            />

            <SegmentedControl
                className="page-segments"
                items={[
                    { id: 'paths', label: 'Paths' },
                    { id: 'dashboard', label: 'Progress' },
                ]}
                value={learningView}
                onChange={setLearningView}
                ariaLabel="Learning view"
            />

            <AnimatePresence initial={false}>
                {showSettings && (
                    <Motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="learning-limit">
                        <div>
                            <span id="learning-limit-label">Paths at once</span>
                            <div className="learning-limit__stepper" role="group" aria-labelledby="learning-limit-label">
                                <button type="button" className="sun-raised" onClick={() => setMaxConcurrentPaths(Math.max(1, maxConcurrentPaths - 1))} disabled={maxConcurrentPaths <= 1} aria-label="Fewer paths"><Minus size={16} /></button>
                                <strong aria-live="polite">{maxConcurrentPaths}</strong>
                                <button type="button" className="sun-raised" onClick={() => setMaxConcurrentPaths(maxConcurrentPaths + 1)} aria-label="More paths"><Plus size={16} /></button>
                            </div>
                        </div>
                    </Motion.div>
                )}
            </AnimatePresence>

            <div className="learning-sections">
                {!canStart && (
                    <p className="learning-quiet">You have {activeCount} of {maxConcurrentPaths} paths in progress. Finish one or raise the limit to start another.</p>
                )}

                {learningView === 'dashboard' ? (
                    <SubjectProgressDashboard
                        subjects={filteredDashboardSubjects}
                        categories={dashboardCategories}
                        selectedCategory={dashboardCategory}
                        onCategoryChange={setDashboardCategory}
                        sortMode={dashboardSort}
                        onSortModeChange={setDashboardSort}
                        showArchived={dashboardShowArchived}
                        onShowArchivedChange={setDashboardShowArchived}
                        onOpenSubject={setCurrentPathId}
                    />
                ) : (
                    <>
                        {inProgressTopics.length > 0 && (
                            <section aria-labelledby="learning-continue-heading">
                                <header className="section-head"><h2 id="learning-continue-heading">Continue</h2></header>
                                <div className="learning-continue">
                                    {inProgressTopics.map((topic) => (
                                        <button key={topic.id} type="button" className="sun-raised" onClick={() => setCurrentPathId(topic.learning_path_id)}>
                                            <span>
                                                <strong>{topic.title}</strong>
                                                <span><i className="tone-dot" data-tone={topic.path?.color || 'purple'} aria-hidden="true" />{topic.path?.name}</span>
                                            </span>
                                            <ChevronRight size={18} aria-hidden="true" />
                                        </button>
                                    ))}
                                </div>
                            </section>
                        )}

                        <TimetableSummary />

                        <section aria-labelledby="learning-paths-heading">
                            <header className="section-head">
                                <h2 id="learning-paths-heading">{showArchived ? 'Archived' : 'Paths'}</h2>
                                <div className="learning-tools">
                                    <label className="pill-search">
                                        <Search size={16} aria-hidden="true" />
                                        <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search" aria-label="Search learning paths" />
                                    </label>
                                    <button type="button" className="learning-tool" aria-pressed={showArchived} onClick={() => setShowArchived(!showArchived)}
                                        aria-label="Show archived" title={showArchived ? 'Back to active paths' : 'Show archived'}>
                                        <Archive size={17} aria-hidden="true" />
                                    </button>
                                </div>
                            </header>

                            {isLoading ? <p className="learning-quiet" role="status">Loading your learning paths…</p> : paths.length > 0 ? (
                                <div className="learning-paths">
                                    {paths.map((path) => (
                                        <LearningPathCard
                                            key={path.id}
                                            path={path}
                                            subject={subjects.find((subject) => subject.id === path.id)}
                                            isPinned={pinnedPathIds.includes(path.id)}
                                            onClick={() => setCurrentPathId(path.id)}
                                            onEdit={(selected) => { setEditingPath(selected); setShowPathModal(true); }}
                                            onDelete={deleteLearningPath}
                                            onArchive={archiveLearningPath}
                                            onRestore={restoreLearningPath}
                                            onTogglePin={handleTogglePinnedPath}
                                        />
                                    ))}
                                </div>
                            ) : searchQuery || showArchived ? (
                                <p className="learning-quiet">{searchQuery ? 'No paths match.' : 'No archived paths.'}</p>
                            ) : (
                                <div className="learning-empty">
                                    <ProgressDial><Plus strokeWidth={2} /></ProgressDial>
                                    <h3>No learning paths yet</h3>
                                    <button type="button" onClick={openNewPath} disabled={!canStart} className="ui-button ui-button--accent">New Path</button>
                                </div>
                            )}
                        </section>
                    </>
                )}
            </div>

            <LearningPathModal
                isOpen={showPathModal}
                onClose={() => { setShowPathModal(false); setEditingPath(null); }}
                onSave={handleSavePath}
                path={editingPath}
                existingCategories={existingCategories}
            />
        </div>
    );
};

export default LearningTrackerContent;
