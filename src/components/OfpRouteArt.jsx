// The picture in the loader shown while an OFP is added to a saved briefing: the two airport codes, a dashed
// route that draws itself between them and a plane flying along it. Moves with CSS only (`.cp-route-*` in index.css).
export default function OfpRouteArt({ dep, arr }) {
  return (
    <div className="cp-route-art" aria-hidden="true">
      <svg viewBox="0 0 200 90" width="200" height="90">
        <path className="cp-route-base" d="M 24 60 Q 100 -10 176 60" />
        <path className="cp-route-draw" pathLength="1" d="M 24 60 Q 100 -10 176 60" />
        <circle className="cp-route-ap" cx="24" cy="60" r="4" />
        <circle className="cp-route-ap" cx="176" cy="60" r="4" />
        <text className="cp-route-code" x="24" y="80">{dep}</text>
        <text className="cp-route-code" x="176" y="80">{arr}</text>
      </svg>
      <svg className="cp-route-plane" viewBox="0 0 24 24" fill="currentColor">
        <path d="M22 12 14 9 9 2H7l2.5 7H5l-2-3H1.5L3 12l-1.5 6H3l2-3h4.5L7 22h2l5-7 8-3Z" />
      </svg>
    </div>
  )
}
