import React from 'react';
import { CircleX, Flower2, Leaf, Sprout } from 'lucide-react';
import { ProgressDial } from '../ui';
import { SEED_HEALTH_META, SEED_STAGE_META } from '../constants/habitSeeds';
import { formatShortTimeValue } from './habitValueUtils';
import { SCORE_MAX } from './habitModalUtils';

const STAGE_ICONS = { seed: Sprout, sprout: Sprout, rooted: Leaf, blooming: Flower2 };
const MISSED = new Set(['missed', 'warning', 'final-warning', 'rotting', 'dead']);

const describeDay = (entry, type) => {
    const date = new Date(`${entry.date}T12:00`).toLocaleDateString([], { month: 'short', day: 'numeric' });
    if (entry.completed && type === 'score') return `${date}: score ${entry.value} of ${SCORE_MAX}`;
    if (entry.completed && type === 'time') return `${date}: ${formatShortTimeValue(entry.value)}`;
    if (entry.completed) return `${date}: done`;
    if (MISSED.has(entry.status)) return `${date}: missed`;
    return `${date}: ${entry.status === 'today' ? 'today' : entry.status === 'ended' ? 'after the seed ended' : 'to come'}`;
};

/** A seed's whole run on one band: kept days join up, missed days leave a gap. */
const SeedRun = ({ entries, type }) => (
    <ol className="seed-run" style={{ '--days': entries.length }} aria-label="Day by day">
        {entries.map((entry, index) => {
            const missed = !entry.completed && MISSED.has(entry.status);
            const state = entry.completed ? 'is-kept' : missed ? 'is-missed' : entry.isToday ? 'is-today' : '';
            return (
                <li key={entry.date} title={describeDay(entry, type)}
                    className={`${state}${entry.completed && entries[index - 1]?.completed ? ' joins-before' : ''}${entry.completed && entries[index + 1]?.completed ? ' joins-after' : ''}`}>
                    <span className="sr-only">{describeDay(entry, type)}</span>
                    {entry.completed && type === 'score' && <span aria-hidden="true">{entry.value}</span>}
                    {entry.completed && type === 'time' && <span className="is-time" aria-hidden="true">{formatShortTimeValue(entry.value)}</span>}
                </li>
            );
        })}
    </ol>
);

const SeedProgressList = ({ seeds, selectedDateStr, canCheckSelectedDate = false, onQuickCheck, onQuickMiss }) => {
    if (!seeds?.length) return null;

    return (
        <section className="seeds" aria-labelledby="seeds-heading">
            <header className="section-head">
                <h2 id="seeds-heading">Seeds</h2>
            </header>
            {seeds.map(({ habit, insight }) => {
                const stage = SEED_STAGE_META[insight.stage] ? insight.stage : 'seed';
                const Icon = insight.ended ? CircleX : STAGE_ICONS[stage];
                const entries = (insight.timeline || []).filter((entry) => entry.scheduled);
                const selected = entries.find((entry) => entry.date === selectedDateStr);
                const canLog = Boolean(selected && canCheckSelectedDate && !insight.ended && selected.status !== 'ended');
                const canCheck = canLog && habit.type !== 'time' && !selected.completed;
                const canMiss = canLog && !MISSED.has(selected.status);
                const health = !insight.ended && insight.health !== 'healthy' && SEED_HEALTH_META[insight.health];
                return (
                    <article key={habit.id} className={`seed${insight.ended ? ' is-ended' : ''}`} data-tone={habit.color || 'slate'}>
                        <div className="seed__head">
                            <ProgressDial value={insight.growthProgress} tone={habit.color || 'slate'}><Icon strokeWidth={2.2} /></ProgressDial>
                            <div className="seed__copy">
                                <h3>{habit.name}</h3>
                                <p title={insight.healthMessage}>
                                    <span>{insight.ended ? 'Ended' : SEED_STAGE_META[stage].shortLabel}</span>
                                    <span>{insight.completedDays} of {insight.durationDays} days</span>
                                    {insight.currentRecoveryStreak > 1 && <span>{insight.currentRecoveryStreak} in a row</span>}
                                    {!insight.ended && insight.completionsToNextStage > 0 && <span>{insight.completionsToNextStage} to the next stage</span>}
                                    {health && <span className="is-warning">{health.label}</span>}
                                </p>
                            </div>
                            <div className="seed__actions">
                                {canMiss && <button type="button" onClick={() => onQuickMiss?.(habit)}>Missed</button>}
                                {canCheck && <button type="button" className="is-primary" onClick={() => onQuickCheck?.(habit)}>Done</button>}
                            </div>
                        </div>
                        <SeedRun entries={entries} type={habit.type} />
                    </article>
                );
            })}
        </section>
    );
};

export default SeedProgressList;
