/**
 * The ring you tick to finish something. It hints at its tick when pointed at,
 * and fills and draws it when done. `steps`, from 0 to 1, fills the rim with how
 * much of the work inside is finished. Goes inside a `.task-check` button.
 */
export const CheckRing = ({ steps = null }) => (
  <svg className="check-ring" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle className="check-ring__rim" cx="12" cy="12" r="10.25" />
    {steps > 0 && <circle className="check-ring__steps" cx="12" cy="12" r="10.25" pathLength="1" strokeDasharray={`${steps} 1`} transform="rotate(-90 12 12)" />}
    <circle className="check-ring__fill" cx="12" cy="12" r="11.125" />
    <path className="check-ring__tick" pathLength="1" d="m7.35 12.5 3.2 3.15 6.1-6.7" />
  </svg>
);
