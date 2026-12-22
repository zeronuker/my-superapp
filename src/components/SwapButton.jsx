// The one swap (⇄) button. Only the icon turns on tap (liveEffects.js), so the key stays put.

// Two opposite arrows, point-symmetric about the centre so a half turn lands on the same picture.
export function SwapIcon({ size = 16 }) {
  return (
    <svg className="cp-swap-ic" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
      <path d="M2 5h12M11 2l3 3-3 3" /><path d="M14 11H2M5 14l-3-3 3-3" />
    </svg>
  )
}

export default function SwapButton({ onClick, label = 'Swap departure and arrival', style }) {
  // tabIndex -1: Tab goes field to field (a button in between took the focus and closed the iPad keyboard).
  return (
    <button type="button" className="cp-btn cp-swap-btn" onClick={onClick} tabIndex={-1} title={label} aria-label={label}
      style={{ boxShadow: 'var(--cp-key)', color: 'var(--cp-acc)', ...style }}>
      <SwapIcon />
    </button>
  )
}
