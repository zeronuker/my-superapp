import { dayCell, periodDates, baseTzOf, routeShort } from '../../../utils/rosterCompare'
import { msToLocal } from '../../../utils/rosterTime'
import { KIND_COLOR, KIND_LABEL, dowOf, dayNum, hm } from '../rosterUi'
import { firstName as fn } from '../../../utils/rosterCompare'

const mono = 'var(--cb-font-mono)'

// What one block says, in the owner's base time.
function blockText(rec, cell) {
  const r = rec.roster
  const tz = baseTzOf(r)
  const lead = cell.own[0] ?? cell.carry[0]
  if (cell.kind === 'none') return { top: '—', bottom: '' }
  if (!lead) return { top: KIND_LABEL[cell.kind], bottom: cell.kind === 'ro' ? 'Request off' : '' }
  if (lead.kind === 'flight') {
    const fin = cell.own.length ? '' : `↓ until ${hm(lead.release, tz)}`
    const carryAfter = cell.own[0] && msToLocal(Date.parse(lead.release), tz).date > cell.date
    return {
      top: `${lead.code} ${routeShort(lead)}`,
      bottom: fin || `${hm(lead.report, tz)}–${hm(lead.release, tz)}${carryAfter ? ' ⁺¹' : ''}`,
    }
  }
  if (lead.kind === 'standby') return { top: lead.code.split(' ')[0], bottom: cell.own.length ? `${hm(lead.report, tz)}–${hm(lead.release, tz)}` : `↓ until ${hm(lead.release, tz)}` }
  if (lead.kind === 'training') return { top: lead.code, bottom: `${hm(lead.report, tz)}–${hm(lead.release, tz)}` }
  if (lead.kind === 'awol' || lead.kind === 'other') return { top: lead.code, bottom: 'to check' }
  return { top: KIND_LABEL[cell.kind], bottom: cell.kind === 'ro' ? 'Request off' : '' }
}

function Block({ rec, cell, master, onOpen }) {
  const color = KIND_COLOR[cell.kind]
  const t = blockText(rec, cell)
  const tappable = cell.duties.length > 0
  const common = {
    display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', borderRadius: 4, minHeight: 38,
    fontFamily: mono, cursor: tappable ? 'pointer' : 'default', overflow: 'hidden',
  }
  const style = master
    ? { ...common, background: `color-mix(in srgb, ${color} ${cell.busy ? 22 : 12}%, var(--cp-bg2))`, border: '1px solid transparent', borderLeft: `3px solid ${color}`, color: 'var(--cp-txt)' }
    : { ...common, background: 'transparent', border: `1px solid ${cell.kind === 'none' ? 'var(--cp-border)' : `color-mix(in srgb, ${color} 45%, var(--cp-border))`}`, color: 'var(--cp-dim)' }
  const inner = (
    <>
      <span style={{ display: 'block', fontSize: 11, fontWeight: master ? 700 : 500, letterSpacing: '0.04em', color: master && cell.kind !== 'none' ? color : undefined, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.top}</span>
      {t.bottom && <span style={{ display: 'block', fontSize: 10, marginTop: 1, color: 'var(--cp-dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.bottom}</span>}
    </>
  )
  return tappable
    ? <button onClick={() => onOpen(rec, cell)} className="cp-roster-block" style={style}>{inner}</button>
    : <div style={style}>{inner}</div>
}

// The month: one row per date, the master's block wide and solid, the compared ones outlined and muted.
// A date everyone is free becomes one full-width bar.
export default function MonthTable({ recs, colorOf, todayIso, onOpen, onMakeMaster, onRemove }) {
  const dates = periodDates(recs[0].roster)
  const n = recs.length
  const grid = `46px minmax(0, 1.5fr) ${n > 1 ? `repeat(${n - 1}, minmax(0, 1fr))` : ''}`
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: grid, gap: 6, position: 'sticky', top: 'var(--cb-top-chrome, 0px)', zIndex: 5, background: 'var(--cp-bg)', padding: '6px 0', borderBottom: '1px solid var(--cp-border)' }}>
        <span />
        {recs.map((rec, i) => (
          <div key={rec.id} style={{ minWidth: 0 }}>
            <div style={{ fontFamily: mono, fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', color: i === 0 ? 'var(--cp-acc)' : 'var(--cp-dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {i === 0 ? '★ ' : ''}{fn(rec.roster.person?.name).toUpperCase()}
            </div>
            {i > 0 && (
              <div style={{ display: 'flex', gap: 4, marginTop: 3 }}>
                <button onClick={() => onMakeMaster(rec.id)} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', fontSize: 9, padding: '2px 6px', minWidth: 0, flexShrink: 0, letterSpacing: '0.06em' }}>★ MASTER</button>
                <button onClick={() => onRemove(rec.id)} aria-label={`Remove ${rec.roster.person?.name}`} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', fontSize: 11, padding: '2px 7px', minWidth: 0, flexShrink: 0, color: 'var(--cp-red)' }}>🗑</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
        {dates.map(date => {
          const cells = recs.map(rec => dayCell(rec.roster, date))
          const allFree = n > 1 && cells.every(c => !c.busy)
          const today = date === todayIso
          return (
            <div key={date} style={{
              display: 'grid', gridTemplateColumns: allFree ? '46px minmax(0, 1fr)' : grid, gap: 6, alignItems: 'stretch',
              padding: '2px 0', borderRadius: 4, background: today ? 'color-mix(in srgb, var(--cp-acc) 8%, transparent)' : 'transparent',
              outline: today ? '1px solid color-mix(in srgb, var(--cp-acc) 45%, transparent)' : 'none',
            }}>
              <div style={{ fontFamily: mono, textAlign: 'center', paddingTop: 5 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: today ? 'var(--cp-acc)' : 'var(--cp-txt)' }}>{dayNum(date)}</div>
                <div style={{ fontSize: 8, letterSpacing: '0.08em', color: 'var(--cp-dim)' }}>{dowOf(date).toUpperCase()}</div>
              </div>
              {allFree
                ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--cp-green)', background: 'color-mix(in srgb, var(--cp-green) 12%, var(--cp-bg2))', border: '1px solid color-mix(in srgb, var(--cp-green) 45%, transparent)', borderRadius: 4, minHeight: 38 }}>
                    ✦ {n === 2 ? 'BOTH FREE' : 'ALL FREE'}
                  </div>
                : recs.map((rec, i) => <Block key={rec.id} rec={rec} cell={cells[i]} master={i === 0} onOpen={onOpen} />)}
            </div>
          )
        })}
      </div>
    </div>
  )
}
