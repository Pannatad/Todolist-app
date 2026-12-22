/**
 * A small copy of the day's dial whose ring fills as something gets done. The
 * face holds a number, a mark or an icon; `tone` names the ring's color.
 */
export const ProgressDial = ({ value = 0, tone, className = '', children }) => {
  const filled = Math.max(0, Math.min(1, value));
  return (
    <span className={`mini-dial progress-dial${filled === 1 ? ' is-full' : ''} ${className}`.trim()} data-tone={tone} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <circle className="progress-dial__arc" cx="50" cy="50" r="43" pathLength="1" transform="rotate(-90 50 50)"
          strokeDasharray={`${filled} 1`} opacity={filled ? 1 : 0} />
      </svg>
      <span className="mini-dial__face sun-raised">{children}</span>
    </span>
  );
};

export default ProgressDial;
