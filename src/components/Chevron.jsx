// The one open / close arrow for a section that unfolds: ▶ closed, turning to ▼ open. Menus and pick-lists keep their ▾.
export default function Chevron({ open, className = '', style }) {
  return <span aria-hidden="true" className={`cp-chev ${className}`} data-open={!!open} style={style}>{'\u25B6\uFE0E'}</span>
}
