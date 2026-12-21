import { dayCell, periodDates, baseTzOf, routeShort, covers } from '../../../utils/rosterCompare'
import { msToLocal } from '../../../utils/rosterTime'
import { KIND_COLOR, KIND_LABEL, dowOf, dayNum, hm } from '../rosterUi'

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
    display: 'block', width: '100%', textAlign: 'left', borderRadius: 4, fontFamily: mono, cursor: tappable ? 'pointer' : 'default', overflow: 'hidden',
    padding: master ? '8px 10px' : '6px 8px', minHeight: master ? 46 : 38,
  }
  const style = master
    ? { ...common, background: `color-mix(in srgb, ${color} ${cell.busy ? 42 : 28}%, var(--cp-bg2))`, border: '1px solid transparent', borderLeft: `5px solid ${color}`, color: 'var(--cp-txt)' }
    : { ...common, background: 'transparent', border: `1px solid ${cell.kind === 'none' ? 'var(--cp-border)' : `color-mix(in srgb, ${color} 45%, var(--cp-border))`}`, color: 'var(--cp-dim)' }
  const inner = (
    <>
      <span style={{ display: 'block', fontSize: master ? 13 : 11, fontWeight: master ? 700 : 500, letterSpacing: '0.04em', color: master ? 'var(--cp-txt)' : undefined, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.top}</span>
      {t.bottom && <span style={{ display: 'block', fontSize: master ? 11 : 10, marginTop: 1, color: master ? 'var(--cp-txt)' : 'var(--cp-dim)', opacity: master ? 0.8 : 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.bottom}</span>}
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
  const grid = `46px repeat(${n}, minmax(0, 1fr))`
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: grid, gap: 6, position: 'sticky', top: 'var(--cb-top-chrome, 0px)', zIndex: 5, background: 'var(--cp-bg)', padding: '6px 0', borderBottom: '1px solid var(--cp-border)' }}>
        <span />
        {recs.map((rec, i) => {
          const master = i === 0
          const color = colorOf(rec.id)
          const p = rec.roster.person ?? {}
          return (
            <div key={rec.id} style={{
              minWidth: 0, position: 'relative', padding: '7px 34px 7px 9px', minHeight: 64, borderRadius: 4, boxSizing: 'border-box',
              background: master ? `color-mix(in srgb, ${color} 34%, var(--cp-bg2))` : 'transparent',
              border: master ? `2px solid ${color}` : '1px solid var(--cp-border2)',
            }}>
              <div style={{ fontFamily: mono, fontSize: master ? 11 : 10, fontWeight: 500, letterSpacing: '0.04em', color: 'var(--cp-txt)', lineHeight: 1.25, overflowWrap: 'anywhere' }}>
                {master ? '★ ' : ''}{p.name ?? 'UNKNOWN'}
              </div>
              <div style={{ fontFamily: mono, fontSize: 10, letterSpacing: '0.06em', color: master ? 'var(--cp-txt)' : 'var(--cp-dim)', opacity: master ? 0.85 : 1, marginTop: 2 }}>
                {[p.rank, p.staffNo].filter(Boolean).join(' · ')}
              </div>
              <div style={{ position: 'absolute', top: 2, right: 2, bottom: 4, width: 28, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' }}>
                <button onClick={() => onRemove(rec.id)} aria-label={`Remove ${p.name}`} style={{
                  width: 28, height: 28, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--cp-dim)', fontSize: 18, lineHeight: 1, padding: 0,
                }}>×</button>
                {!master && (
                  <button onClick={() => onMakeMaster(rec.id)} aria-label={`Make ${p.name} the master roster`} title="Make master" className="cp-btn" style={{
                    width: 24, height: 24, minWidth: 0, padding: 0, boxShadow: 'var(--cp-key)', fontSize: 13, lineHeight: 1,
                  }}>★</button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
        {dates.map(date => {
          const cells = recs.map(rec => dayCell(rec.roster, date))
          const allFree = n > 1 && cells.every((c, i) => !c.busy && covers(recs[i].roster, date))
          const today = date === todayIso
          return (
            <div key={date} style={{
              display: 'grid', gridTemplateColumns: allFree ? '46px minmax(0, 1fr)' : grid, gap: 6, alignItems: 'stretch',
              padding: '2px 0', borderRadius: 4, background: today ? 'color-mix(in srgb, var(--cp-acc) 8%, transparent)' : 'transparent',
              outline: today ? '1px solid color-mix(in srgb, var(--cp-acc) 45%, transparent)' : 'none',
            }}>
              <div style={{ fontFamily: mono, textAlign: 'center', paddingTop: 5 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: today ? 'var(--cp-acc)' : 'var(--cp-txt)' }}>{dayNum(date)}</div>
                <div style={{ fontSize: 8, letterSpacing: '0.08em', color: 'var(--cp-dim)' }}>{dowOf(date).toUpperCase()}</div>
              </div>
              {allFree
                ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: mono, fontSize: 12, fontWeight: 500, letterSpacing: '0.1em', color: 'var(--cp-green)', background: 'color-mix(in srgb, var(--cp-green) 14%, var(--cp-bg2))', border: '1px solid color-mix(in srgb, var(--cp-green) 55%, transparent)', borderRadius: 4, minHeight: 46 }}>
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
