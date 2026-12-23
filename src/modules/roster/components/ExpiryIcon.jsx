import { sectorRowColors } from '../../dutylog/utils/sectorColors'

// Line drawings for the Qualifications tab, one per kind of item (names in utils/expiryItems.js). 24 grid, stroke only, each kind in its own colour.
const D = {
  approach: ['M3 21l5-15h8l5 15', 'M12 8v2.5M12 13.5V16M12 19v2'],
  edto: ['M2 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0', 'M4 11l16-6-5 9-3-3z'],
  fuel: ['M5 21V4h9v17M3 21h13M7 8h5', 'M14 9h3l2 2v7a1.5 1.5 0 0 0 3 0V9l-3-3'],
  seat: ['M8 3c-1.2 0-2 1-1.8 2.2L7.5 14H16l2 6', 'M7.5 14L6 21M12 14v7'],
  altitude: ['M8 20V5M5 8l3-3 3 3', 'M16 4v15M13 16l3 3 3-3'],
  upset: ['M3 15l18-6', 'M5.6 18.4A9 9 0 1 1 18.4 5.6'],
  landing: ['M3 21h18', 'M4 6l15 8-2.6 1.2L5 10z'],
  takeoff: ['M3 21h18', 'M4 15L18 7l1.2 2.6L6 17z'],
  check: ['M9 4h6v3H9zM7 5H5v16h14V5h-2', 'M9 14l2 2 4-4'],
  instrument: ['M12 12l4-4M12 5v1.5M5 12h1.5M19 12h-1.5', 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0'],
  licence: ['M5 6h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z', 'M7 11h4M7 15h3M14 16c0-1.2 1-2 2-2s2 .8 2 2M16 10.2a1.6 1.6 0 1 0 .01 0'],
  door: ['M6 21V4h12v17M3 21h18', 'M14.5 12.5h.01'],
  shield: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'],
  shieldcheck: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'M8.5 12l2.5 2.5 4.5-5'],
  medical: ['M4 7h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z', 'M9 7V4h6v3M12 10.5v6M9 13.5h6'],
  passport: ['M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M9 17h6M9 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0M9 12h6M12 9a6 6 0 0 1 0 6'],
  id: ['M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M10 3v2h4V3M9.5 11.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0M8 18c0-2 2-3.2 4-3.2s4 1.2 4 3.2'],
  crm: ['M3 20c0-3 2.5-5 6-5s6 2 6 5M6.5 8a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0', 'M16 14.5c3 0 5 1.5 5 4.5M14.8 6.2a2.5 2.5 0 1 1 1.8 4.6'],
  pass: ['M9 3l3 5 3-5', 'M7 9h10v12H7zM12 13v4'],
  hazard: ['M12 2l10 10-10 10L2 12z', 'M12 7v6M12 16.5h.01'],
  fire: ['M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z'],
  sep: ['M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0M8.5 12a3.5 3.5 0 1 0 7 0 3.5 3.5 0 0 0-7 0', 'M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9'],
  elp: ['M4 5h16v11H9l-5 4z', 'M8 9h8M8 12h5'],
  generic: ['M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M4 10h16M9 3v4M15 3v4'],
}

const colorFor = name => sectorRowColors[Math.max(0, Object.keys(D).indexOf(name)) % sectorRowColors.length]

export default function ExpiryIcon({ name, size = 22, color }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? colorFor(name)} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
      {(D[name] ?? D.generic).map((d, i) => <path key={i} d={d} />)}
    </svg>
  )
}

