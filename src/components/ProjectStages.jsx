import { Fragment } from 'react';
import { ChevronRight } from 'lucide-react';

/**
 * A project's stages laid end to end on one band, each filling as its tasks
 * get done. Each stage: { id, name, done, total, note, late }. With `children`
 * a stage opens and closes, and they show what is in the open one.
 */
export const ProjectStages = ({ stages, activeId, onSelect, tone, label, children }) => {
    const collapsible = children !== undefined;
    return (
        <div className="stages" data-tone={tone} role="group" aria-label={label} style={{ '--count': stages.length }}>
            {stages.map((stage, index) => {
                const active = stage.id === activeId;
                return (
                    <Fragment key={stage.id}>
                        <button type="button" onClick={() => onSelect(stage.id)}
                            className={`stage${active ? ' is-active' : ''}${index === 0 ? ' is-first' : ''}${index === stages.length - 1 ? ' is-last' : ''}${index % 2 ? ' is-even' : ''}`}
                            {...(collapsible ? { 'aria-expanded': active } : { 'aria-pressed': active })}>
                            <span className="stage__track" aria-hidden="true"><span style={{ width: `${stage.total ? (stage.done / stage.total) * 100 : 0}%` }} /></span>
                            <span className="stage__name">
                                {stage.name}
                                {collapsible && <ChevronRight size={14} aria-hidden="true" />}
                            </span>
                            <span className="stage__meta">
                                <span>{stage.total ? `${stage.done} of ${stage.total}` : 'No tasks'}</span>
                                {stage.note && <span className={stage.late ? 'is-late' : undefined}>{stage.note}</span>}
                            </span>
                        </button>
                        {active && children}
                    </Fragment>
                );
            })}
        </div>
    );
};

export default ProjectStages;
