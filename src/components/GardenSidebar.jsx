import { Reorder } from 'framer-motion';
import { Check, Play, Plus, X } from 'lucide-react';
import { confirmAction } from '../utils/confirm';
import { ChunkReorderItem } from './gardenTaskRows';

const GardenSidebar = ({ view }) => {
    const { addChunk, addNestedSubtask, chunkTotalMinutes, clearSelectedTask, completedChunks, deleteChunk, onCompleteTask, onDeleteTask, deleteNestedSubtask, existingSubjects, expandedChunkIds, formatEstimatedTime, isTaskSaving, newChunkEstimate, newChunkTitle, newNestedDrafts, reorderChunks, saveChunkOrder, saveTaskDetails, selectedChunks, selectedTask, setFocusTask, setNewChunkEstimate, setNewChunkTitle, taskDraft, toggleChunkExpanded, updateChunk, updateNestedSubtask, updateNestedDraft, updateTaskDraft, visibleChunks } = view;
    if (!selectedTask) return null;

    // Fields save themselves: text on blur or Enter, pickers as soon as they change.
    const commit = (updates) => saveTaskDetails(updates);

    return <div className="task-detail-panel">
        <section className="task-detail-fields">
            <div className="task-detail-heading">
                <label><span className="sr-only">Task title</span><input value={taskDraft.title} onChange={(event) => updateTaskDraft({ title: event.target.value })} onBlur={() => commit()} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }} placeholder="Task title" /></label>
                <button type="button" className="task-detail-close" onClick={clearSelectedTask} aria-label="Close task details"><X size={18} /></button>
            </div>
            <div className="task-detail-grid">
                <label><span>Due date</span><input type="date" value={taskDraft.date} onChange={(event) => commit({ date: event.target.value })} /></label>
                <label><span>Time</span><input type="time" value={taskDraft.time} onChange={(event) => commit({ time: event.target.value })} disabled={!taskDraft.date} /></label>
                <label><span>Category</span><input value={taskDraft.subject} onChange={(event) => updateTaskDraft({ subject: event.target.value })} onBlur={() => commit()} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }} list="garden-task-categories" placeholder="None" /><datalist id="garden-task-categories">{existingSubjects.map((subject) => <option key={subject} value={subject} />)}</datalist></label>
                <div><span>Estimate</span><output>{formatEstimatedTime(chunkTotalMinutes) || 'No estimate'}</output></div>
            </div>
            <div className="task-detail-actions">
                {isTaskSaving && <span className="task-detail-saving" aria-live="polite">Saving…</span>}
                {taskDraft.date && <button type="button" className="ui-text-button" onClick={() => commit({ date: '', time: '09:00' })}>Clear due date</button>}
            </div>
        </section>
        <div className="form-group task-detail-quick">
            <button type="button" className="form-field form-option form-option--tinted" onClick={() => { clearSelectedTask(); onCompleteTask(selectedTask.id); }}>
                <Check size={17} strokeWidth={2.6} aria-hidden="true" />Mark Complete
            </button>
            <button type="button" className="form-field form-option form-option--tinted" onClick={() => { clearSelectedTask(); setFocusTask(selectedTask); }}>
                <Play size={17} strokeWidth={2.4} aria-hidden="true" />Start Focus
            </button>
        </div>
        <section className="task-subtasks">
            <header><div><h2>Subtasks</h2>{selectedChunks.length > 0 && <p>{completedChunks} of {selectedChunks.length} done{chunkTotalMinutes > 0 && `, ${formatEstimatedTime(chunkTotalMinutes)} in all`}</p>}</div></header>
            <Reorder.Group axis="y" values={visibleChunks} onReorder={reorderChunks} className="task-subtask-list">
                {visibleChunks.map((chunk) => <ChunkReorderItem key={chunk.id} chunk={chunk} expandedChunkIds={expandedChunkIds} newNestedDraft={newNestedDrafts[chunk.id]} onAddNested={addNestedSubtask} onDelete={deleteChunk} onDeleteNested={deleteNestedSubtask} onDragEnd={saveChunkOrder} onToggleExpanded={toggleChunkExpanded} onUpdate={updateChunk} onUpdateNested={updateNestedSubtask} onUpdateNestedDraft={updateNestedDraft} />)}
            </Reorder.Group>
            <div className="new-subtask-row">
                <span className="new-subtask-row__plus" aria-hidden="true"><Plus size={14} strokeWidth={2.8} /></span>
                <input value={newChunkTitle} onChange={(event) => setNewChunkTitle(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addChunk(); } }} placeholder="Add subtask" aria-label="New subtask title" />
                <label className="subtask-estimate">
                    <input type="number" min="1" value={newChunkEstimate} onChange={(event) => setNewChunkEstimate(event.target.value)} placeholder="–" aria-label="New subtask estimate in minutes" />
                    <span aria-hidden="true">m</span>
                </label>
                {newChunkTitle.trim() && <button type="button" className="ui-text-button" onClick={addChunk}>Add</button>}
            </div>
        </section>
        {onDeleteTask && (
            <div className="form-group task-detail-delete">
                <button
                    type="button"
                    className="form-field form-option form-option--destructive"
                    onClick={() => {
                        if (!confirmAction(`Delete "${selectedTask.title}"?`)) return;
                        clearSelectedTask();
                        onDeleteTask(selectedTask.id);
                    }}
                >
                    Delete Task
                </button>
            </div>
        )}
    </div>;
};

export default GardenSidebar;
