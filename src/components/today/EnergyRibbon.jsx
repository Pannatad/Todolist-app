import { buildEnergyBlocks, formatEstimate, summarizeEnergy } from '../../utils/dayPlan';

/**
 * How the day's energy is spread: one colored block per schedule entry, sized
 * by its length, in time order. No visible labels; screen readers get the totals.
 */
const EnergyRibbon = ({ entries }) => {
    const blocks = buildEnergyBlocks(entries);
    if (blocks.length === 0) return null;
    const description = summarizeEnergy(blocks)
        .map((group) => `${group.label} ${formatEstimate(group.minutes)}`)
        .join(', ');

    return (
        <div className="energy-ribbon" role="img" aria-label={`Energy for the day: ${description}`}>
            {blocks.map((block) => (
                <span
                    key={block.key}
                    className="energy-ribbon__block"
                    style={{ '--energy': block.color, flexGrow: block.minutes }}
                    title={`${block.title} · ${formatEstimate(block.minutes)}`}
                />
            ))}
        </div>
    );
};

export default EnergyRibbon;
