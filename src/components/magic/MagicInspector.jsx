import { ArrowUp, ChevronRight, LayoutTemplate, Pencil, Plus, Trash2, Unlink } from 'lucide-react';
import { HourDial, SegmentedControl } from '../../ui';
import { ScheduleEnergyControl } from '../ScheduleEnergyField';
import { SCHEDULE_ITEM_KINDS } from '../../services/magicSchedule';
import { normalizeSchedulePriority, SCHEDULE_PRIORITIES } from '../../utils/schedulePriority';
import { scheduleEnergyColor } from '../../utils/scheduleEnergy';
import { minuteOfDay, spellMinutes } from '../../utils/dayDial';
import { itemDuration, itemKind, itemStart, parentId, rangeLabel, recurrenceType } from './scheduleItem';

const PRIORITY_ITEMS = SCHEDULE_PRIORITIES.map(({ id, label }) => ({ id, label }));

const INTENTS = [
    { id: 'add', label: 'Add', hint: 'Create a new block or template', placeholder: 'What would you like to add?' },
    { id: 'delete', label: 'Delete', hint: 'Remove an existing block', placeholder: 'Which block should go?' },
    { id: 'modify', label: 'Change', hint: 'Move, resize, or rename a block', placeholder: 'What should change?' },
    { id: 'ask', label: 'Ask', hint: 'Get schedule advice or an explanation', placeholder: 'Ask about your schedule' },
];

/** Everything about one block. `item` may be a single day of a repeating one. */
export const BlockDetails = ({ item, live, nested, template, onPriority, onEnergy, onEdit, onAddNested, onDetach, onSelect, onDelete, onUpdateFromTemplate }) => {
    const shell = itemKind(item) === SCHEDULE_ITEM_KINDS.FLEXIBLE_SHELL;
    const repeat = recurrenceType(item);
    const facts = [
        shell && 'Flexible shell',
        parentId(item) && 'Nested',
        repeat !== 'none' && `Repeats ${repeat}`,
        item.sourceTemplateId && 'From a template',
    ].filter(Boolean);

    return (
        <div className="block-details">
            <header className="block-details__head">
                <HourDial start={minuteOfDay(itemStart(item))} minutes={itemDuration(item)} color={scheduleEnergyColor((live || item).color)}>
                    {spellMinutes(itemDuration(item))}
                </HourDial>
                <div>
                    <h3>{item.title}</h3>
                    <p>{rangeLabel(item)}</p>
                    {facts.length > 0 && <p>{facts.join(', ')}</p>}
                </div>
            </header>

            <div className="block-details__field">
                <span>Priority</span>
                <SegmentedControl items={PRIORITY_ITEMS} value={normalizeSchedulePriority((live || item).priority)} onChange={onPriority} ariaLabel="Priority" className="band-segments" />
            </div>
            <div className="block-details__field">
                <span>Energy</span>
                <ScheduleEnergyControl value={(live || item).color} onChange={onEnergy} className="band-segments" />
            </div>
            {repeat !== 'none' && <p className="block-details__note">Applies to every repeat. Use Edit details for one day.</p>}

            {template && (
                <div className="block-details__update">
                    <p>A newer version of this template is available. Past days and days you changed stay as they are.</p>
                    <button type="button" onClick={onUpdateFromTemplate}><LayoutTemplate size={16} aria-hidden="true" /> Update future repeats</button>
                </div>
            )}

            {nested.length > 0 && (
                <div className="block-details__nested">
                    <span>Inside</span>
                    {nested.map((child) => (
                        <button type="button" key={child.id} onClick={() => onSelect(child)}>
                            <i className="tone-dot" style={{ '--tone': scheduleEnergyColor(child.color) }} aria-hidden="true" />
                            <span><strong>{child.title}</strong><small>{rangeLabel(child)}</small></span>
                            <ChevronRight size={16} aria-hidden="true" />
                        </button>
                    ))}
                </div>
            )}

            <div className="block-details__actions">
                <button type="button" className="is-main" onClick={onEdit}><Pencil size={16} aria-hidden="true" /> Edit details</button>
                {shell && <button type="button" onClick={onAddNested}><Plus size={16} aria-hidden="true" /> Add something inside</button>}
                {parentId(item) && <button type="button" onClick={onDetach}><Unlink size={16} aria-hidden="true" /> Take out of the shell</button>}
                {shell ? (
                    <>
                        {repeat !== 'none' && <button type="button" className="is-danger" onClick={() => onDelete('delete_children', true)}><Trash2 size={16} aria-hidden="true" /> Delete this day and what is inside</button>}
                        <button type="button" className="is-danger" onClick={() => onDelete('detach_children')}><Unlink size={16} aria-hidden="true" /> Delete the shell only</button>
                        <button type="button" className="is-danger" onClick={() => onDelete('delete_children')}><Trash2 size={16} aria-hidden="true" /> Delete the shell and what is inside</button>
                    </>
                ) : repeat !== 'none' ? (
                    <>
                        <button type="button" className="is-danger" onClick={() => onDelete('event', true)}><Trash2 size={16} aria-hidden="true" /> Delete this day</button>
                        <button type="button" className="is-danger" onClick={() => onDelete()}><Trash2 size={16} aria-hidden="true" /> Delete every repeat</button>
                    </>
                ) : (
                    <button type="button" className="is-danger" onClick={() => onDelete()}><Trash2 size={16} aria-hidden="true" /> Delete event</button>
                )}
            </div>
        </div>
    );
};

/** Chat that drafts schedule changes. Nothing is saved until they are confirmed. */
export const AssistantPanel = ({ messages, busy, proposed, intent, input, onIntent, onInput, onSend, onConfirm, onDismiss }) => (
    <div className="block-assistant">
        <div className="block-assistant__messages">
            {!messages.length && <p className="block-assistant__hint">Describe a change to your schedule. You see it before anything is saved.</p>}
            {messages.map((message, index) => (
                <p key={`${message.role}-${index}`} className={`block-assistant__message is-${message.role}`}>
                    <span className="sr-only">{message.role === 'user' ? 'You' : 'Assistant'}: </span>
                    {message.content}
                </p>
            ))}
            {busy && <p className="block-assistant__hint" role="status">Looking at your schedule…</p>}
        </div>
        {proposed && (
            <div className="block-assistant__proposed">
                <strong>{proposed.length === 1 ? '1 change' : `${proposed.length} changes`} to confirm</strong>
                {proposed.map((action, index) => <span key={`${action.type}-${index}`}>{action.explanation || action.type.replaceAll('_', ' ')}</span>)}
                <div>
                    <button type="button" onClick={onDismiss}>Cancel</button>
                    <button type="button" className="is-main" onClick={onConfirm}>Confirm</button>
                </div>
            </div>
        )}
        <div className="block-assistant__intents" role="group" aria-label="What this is about (optional)">
            {INTENTS.map(({ id, label, hint }) => (
                <button type="button" key={id} aria-pressed={intent === id} title={hint} onClick={() => onIntent(intent === id ? null : id)}>{label}</button>
            ))}
        </div>
        <div className="block-assistant__composer">
            <textarea
                value={input}
                aria-label="Message the schedule assistant"
                onChange={(event) => onInput(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        onSend();
                    }
                }}
                placeholder={INTENTS.find(({ id }) => id === intent)?.placeholder || 'Describe a change'}
                rows={2}
            />
            <button type="button" onClick={onSend} disabled={!input.trim() || busy} aria-label="Send"><ArrowUp size={18} aria-hidden="true" /></button>
        </div>
    </div>
);
