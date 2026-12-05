import { useState, useRef } from 'react'
import Collapse from '../../../components/Collapse'
import { T } from './tokens'

const CARDINALS = [
  { label: 'N', angle: 0   },
  { label: 'E', angle: 90  },
  { label: 'S', angle: 180 },
  { label: 'W', angle: 270 },
]

const TICKS = Array.from({ length: 72 }, (_, i) => i * 5)

/**
 * Returns a continuously-increasing angle that tracks `target` (a 0–360° value)
 * by the shortest signed step each update. This stops CSS rotations from
 * spinning ~360° the "long way" when the heading wraps past north (0/360°).
 */
function useUnwrappedAngle(target) {
  const ref = useRef(target ?? 0)
  if (target != null) {
    const delta = ((target - ref.current) % 360 + 540) % 360 - 180  // shortest step ∈ (-180,180]
    ref.current += delta
  }
  return ref.current
}

export default function CompassDial({
  needleAngle  = 0,
  bearing      = 0,
  heading      = null,
  live         = false,
  permissionNeeded = false,
  onRequestPermission,
}) {
  const [showCalibration, setShowCalibration] = useState(false)
  const size = 230
  const cx = size / 2, cy = size / 2
  const R  = size / 2 - 14

  // Unwrapped angles so the rose + needle rotate the short way across north
  const roseAngle   = useUnwrappedAngle(live && heading != null ? -heading : 0)
  const needleAngleC = useUnwrappedAngle(needleAngle)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>

      {/* SVG compass */}
      <svg
        width={size} height={size}
        viewBox={`0 0 ${size} ${size}`}
        onClick={permissionNeeded ? onRequestPermission : undefined}
        style={{ cursor: permissionNeeded ? 'pointer' : 'default', display: 'block' }}
      >
        {/* Static background ring */}
        <circle cx={cx} cy={cy} r={R}
          fill="var(--cp-bg3, #1b2340)" stroke="var(--cp-border2)" strokeWidth={1.5} />

        {/* Rotating compass rose — spins with device so N always tracks real North */}
        <g transform={`rotate(${roseAngle}, ${cx}, ${cy})`}
           style={{ transition: live ? 'transform 0.15s ease-out' : 'none' }}>

          {/* Inner ring */}
          <circle cx={cx} cy={cy} r={R - 22}
            fill="none" stroke="var(--cp-border)" strokeWidth={1} />

          {/* Tick marks */}
          {TICKS.map(deg => {
            const len = deg % 90 === 0 ? 11 : deg % 45 === 0 ? 7 : 4
            const a  = (deg * Math.PI) / 180
            const x1 = cx + (R - 2) * Math.sin(a)
            const y1 = cy - (R - 2) * Math.cos(a)
            const x2 = cx + (R - 2 - len) * Math.sin(a)
            const y2 = cy - (R - 2 - len) * Math.cos(a)
            return (
              <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={deg % 90 === 0 ? 'var(--cp-muted)' : 'var(--cp-border)'}
                strokeWidth={deg % 90 === 0 ? 1.5 : 0.8} />
            )
          })}

          {/* Cardinal labels */}
          {CARDINALS.map(({ label, angle }) => {
            const a  = (angle * Math.PI) / 180
            const lx = cx + (R - 32) * Math.sin(a)
            const ly = cy - (R - 32) * Math.cos(a)
            return (
              <text key={label} x={lx} y={ly}
                textAnchor="middle" dominantBaseline="central"
                fontFamily="var(--cb-font-mono)"
                fontSize={label === 'N' ? 14 : 12}
                fontWeight="700"
                fill={label === 'N' ? 'var(--cp-acc)' : 'var(--cp-muted)'}>
                {label}
              </text>
            )
          })}
        </g>

        {/* Qibla needle — rotates to needleAngle (unwrapped to avoid north-cross spin) */}
        <g transform={`rotate(${needleAngleC}, ${cx}, ${cy})`}
           style={{ transition: live ? 'transform 0.15s ease-out' : 'none' }}>
          {/* Pointing tip (toward Mecca) */}
          <polygon
            points={`${cx},${cy - R + 38} ${cx - 7},${cy + 14} ${cx + 7},${cy + 14}`}
            fill="var(--cp-acc)" opacity={0.9} />
          {/* Counter tail */}
          <polygon
            points={`${cx},${cy + R - 38} ${cx - 7},${cy - 14} ${cx + 7},${cy - 14}`}
            fill="var(--cp-dim)" opacity={0.35} />

          {/* Kaaba emoji at needle tip */}
          <text x={cx} y={cy - R + 24}
            textAnchor="middle" dominantBaseline="central"
            fontSize={15}>🕋</text>
        </g>

        {/* Centre pivot */}
        <circle cx={cx} cy={cy} r={5}
          fill="var(--cp-bg3, #1b2340)"
          stroke="var(--cp-acc)" strokeWidth={1.5} />
      </svg>

      {/* Bearing readout */}
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontFamily: T.mono, fontSize: 32, fontWeight: 700,
          color: T.ink, letterSpacing: '0.04em' }}>
          {Math.round(bearing)}°
        </div>
        <div style={{ fontFamily: T.mono, fontSize: 11, color: T.dim,
          letterSpacing: '0.12em', marginTop: 2 }}>
          TOWARD MECCA
        </div>
      </div>

      {/* Status */}
      {permissionNeeded ? (
        <div style={{ textAlign: 'center', cursor: 'pointer' }} onClick={onRequestPermission}>
          <div style={{ fontFamily: T.mono, fontSize: 9, color: 'var(--cp-acc)',
            letterSpacing: '0.12em', border: '1px solid rgba(var(--cp-acc-rgb,63,224,197),0.35)',
            borderRadius: 4, padding: '6px 14px' }}>
            TAP COMPASS TO ENABLE (iOS)
          </div>
        </div>
      ) : live ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%',
            background: T.green, display: 'inline-block', flexShrink: 0 }} />
          <span style={{ fontFamily: T.mono, fontSize: 9,
            color: T.green, letterSpacing: '0.12em' }}>LIVE COMPASS ACTIVE</span>
        </div>
      ) : (
        <div style={{ background: 'rgba(251,146,60,0.1)', border: '1px solid rgba(251,146,60,0.25)',
          borderRadius: 4, padding: '8px 16px', textAlign: 'center' }}>
          <div style={{ fontFamily: T.mono, fontSize: 9, color: T.orange,
            letterSpacing: '0.12em', marginBottom: 4 }}>
            COMPASS SENSOR UNAVAILABLE
          </div>
          <div style={{ fontFamily: T.sans, fontSize: 11, color: T.dim, lineHeight: 1.5 }}>
            Face <strong style={{ color: T.ink }}>{Math.round(bearing)}°</strong> to face the Qiblat
          </div>
        </div>
      )}

      {/* Calibrate button — shown when compass is live */}
      {!permissionNeeded && live && (
        <button
          onClick={() => setShowCalibration(v => !v)}
          style={{ boxShadow: 'var(--cp-key)',
            background: 'var(--cb-surface-2)',
            border: `1px solid ${T.bord2}`,
            borderRadius: 4, padding: '6px 16px', cursor: 'pointer',
            fontFamily: T.mono, fontSize: 9, letterSpacing: '0.12em',
            color: T.dim,
          }}
        >
          ✦ CALIBRATE COMPASS
        </button>
      )}

      {/* Calibration instructions panel */}
      <Collapse open={showCalibration} style={{ width: '100%' }}>
        <div style={{
          background: 'rgba(var(--cp-acc-rgb,63,224,197),0.05)',
          border: '1px solid rgba(var(--cp-acc-rgb,63,224,197),0.2)',
          borderRadius: 4, padding: '16px 18px',
          textAlign: 'center', width: '100%',
        }}>
          <div style={{ fontSize: 36, marginBottom: 10 }}>∞</div>
          <div style={{ fontFamily: T.mono, fontSize: 9, color: 'var(--cp-acc)',
            letterSpacing: '0.16em', marginBottom: 8 }}>
            HOW TO CALIBRATE
          </div>
          <div style={{ fontFamily: T.sans, fontSize: 13, color: T.ink2,
            lineHeight: 1.7, marginBottom: 14 }}>
            Hold your phone flat and move it in a <strong style={{ color: T.ink }}>figure-8 motion</strong> several times until the needle stabilises.
          </div>
          <div style={{ fontFamily: T.sans, fontSize: 11, color: T.dim,
            lineHeight: 1.6, marginBottom: 14 }}>
            Keep away from metal objects, magnets, and electronic devices which can interfere with the compass.
          </div>
          <button
            onClick={() => setShowCalibration(false)}
            style={{ boxShadow: 'var(--cp-key)',
              background: 'rgba(var(--cp-acc-rgb,63,224,197),0.1)',
              border: '1px solid rgba(var(--cp-acc-rgb,63,224,197),0.3)',
              borderRadius: 4, padding: '6px 20px', cursor: 'pointer',
              fontFamily: T.mono, fontSize: 9, letterSpacing: '0.12em',
              color: 'var(--cp-acc)',
            }}
          >
            GOT IT
          </button>
        </div>
      </Collapse>
    </div>
  )
}
