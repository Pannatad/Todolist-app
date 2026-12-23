/* Hand-drawn glyphs for the header buttons, on a 20-unit grid. They move a
 * little when the button is pointed at; see "Header buttons" in ui.css. */
const Glyph = ({ name, size = 20, children }) => (
  <svg className={`glyph glyph--${name}`} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

export const PlusGlyph = ({ size }) => <Glyph name="plus" size={size}><path d="M10 4.25v11.5M4.25 10h11.5" /></Glyph>;

export const MoreGlyph = ({ size }) => (
  <Glyph name="more" size={size}>
    <circle cx="4.25" cy="10" r="1.8" /><circle cx="10" cy="10" r="1.8" /><circle cx="15.75" cy="10" r="1.8" />
  </Glyph>
);

export const UndoGlyph = ({ size }) => (
  <Glyph name="undo" size={size}>
    <path d="M7.5 7.5h4.4a4.1 4.1 0 0 1 0 8.2H8" />
    <path className="glyph__solid" d="M7.3 4.3v6.4L3.4 7.5l3.9-3.2Z" />
  </Glyph>
);
