import { useState } from 'react'
import DatePicker from '@brand/DatePicker'
import Select from '@brand/Select'
import ExpiryIcon from './ExpiryIcon'
import { EXPIRY_ITEMS, OTHER, iconFor } from '../../../utils/expiryItems'
import { daysLeft, band, yearShare, sortByDate, expiryError } from '../../../utils/expiry'
import { Label } from './ui'
import Sheet from './Sheet'
import Collapse from '../../../components/Collapse'

const mono = 'var(--cb-font-mono)'
const COLOR = { green: 'var(--cp-green)', amber: 'var(--cp-yellow)', red: 'var(--cp-red)', expired: 'var(--cp-red)' }

function Row({ e, today, leaving, onRemove }) {
  const days = e.date ? daysLeft(e.date, today) : null
  const b = e.date ? band(days) : null
  const color = b ? COLOR[b] : 'var(--cp-border2)'
  return (
    <div className={`cp-roster-pop${leaving ? ' is-closing' : ''}`} style={{
      display: 'grid', gridTemplateColumns: '64px 24px minmax(0, 1fr) 28px', alignItems: 'center', gap: 10, padding: '10px 10px 10px 12px', marginBottom: 6,
      border: '1px solid var(--cp-border)', borderLeft: `4px solid ${color}`, borderRadius: 4, background: 'var(--cp-bg2)',
    }}>
      <div style={{ textAlign: 'center', fontFamily: 'var(--cb-font-mono)', color: e.date ? color : 'var(--cp-dim)' }}>
        <div style={{ fontSize: 22, fontWeight: 500, lineHeight: 1 }}>{e.date ? Math.abs(days) : '∞'}</div>
        <div style={{ fontSize: 8.5, letterSpacing: '0.12em', marginTop: 3 }}>{!e.date ? 'NO EXPIRY' : b === 'expired' ? 'DAYS AGO' : days === 1 ? 'DAY LEFT' : 'DAYS LEFT'}</div>
      </div>
      <span style={{ display: 'flex' }}><ExpiryIcon name={iconFor(e)} size={24} /></span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontFamily: mono, fontSize: 12, color: 'var(--cp-txt)', overflowWrap: 'anywhere' }}>{e.text}</div>
        {e.date && <>
          <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10, color: 'var(--cp-dim)', margin: '2px 0 6px' }}>{e.date.slice(8)}/{e.date.slice(5, 7)}/{e.date.slice(0, 4)}</div>
          <div style={{ height: 4, background: 'var(--cp-bg3)', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${yearShare(days) * 100}%`, background: color, transition: 'width var(--cp-dur) var(--cb-ease)' }} />
          </div>
        </>}
      </div>
      <button onClick={() => onRemove(e.id)} aria-label={`Remove ${e.text}`} className="cp-btn" style={{ width: 28, height: 28, minWidth: 0, padding: 0, boxShadow: 'var(--cp-key)', border: '1px solid color-mix(in srgb, var(--cp-red) 40%, transparent)', background: 'color-mix(in srgb, var(--cp-red) 10%, var(--cb-surface-2))', color: 'var(--cp-red)', fontSize: 12, lineHeight: 1, flexShrink: 0 }}>✕</button>
    </div>
  )
}

// Your own qualifications and their expiry dates (licence, medical, passport ...), typed in by hand, soonest first.
export default function ExpiryTab({ list, today, leavingId, onAdd, onRemove }) {
  const [adding, setAdding] = useState(false)
  const [item, setItem] = useState(EXPIRY_ITEMS[0].code)
  const [custom, setCustom] = useState('')
  const [date, setDate] = useState('')
  const [never, setNever] = useState(false)
  const [error, setError] = useState('')
  const open = () => { setCustom(''); setDate(''); setNever(false); setError(''); setAdding(true) }
  const add = () => {
    const picked = EXPIRY_ITEMS.find(i => i.code === item)
    const text = picked ? picked.name : custom
    const msg = expiryError(text, date, never)
    setError(msg)
    if (msg) return
    onAdd(text, never ? '' : date, picked?.code)
    setAdding(false)
  }
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <Label style={{ margin: 0 }}>Your qualifications</Label>
        <button type="button" onClick={open} aria-label="Add a qualification" title="Add a qualification" className="cp-btn" style={{ boxShadow: 'var(--cp-key)', width: 36, height: 36, minWidth: 0, padding: 0, fontSize: 20, lineHeight: 1, color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)' }}>+</button>
      </div>
      {list.length === 0
        ? <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6 }}>Nothing yet. Tap + to add a licence, medical or passport. Days left show here.</div>
        : sortByDate(list).map(e => <Row key={e.id} e={e} today={today} leaving={leavingId === e.id} onRemove={onRemove} />)}
      <Sheet open={adding} onClose={() => setAdding(false)} title="ADD A QUALIFICATION">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Select value={item} onChange={v => { setItem(v); setError('') }} aria-label="What expires" style={{ minWidth: 0, width: '100%', fontSize: 12, padding: '8px', background: 'var(--cp-bginput)', border: '1px solid var(--cp-border)', borderRadius: 4, color: 'var(--cp-txt)', fontFamily: 'var(--cb-font-mono)', outline: 'none', cursor: 'pointer' }}
            options={[...EXPIRY_ITEMS.map(i => ({ value: i.code, label: i.name })), { value: OTHER, label: 'Other (type your own)' }]} />
          {item === OTHER && (
            <input className="cp-input" value={custom} onChange={e => { setCustom(e.target.value); setError('') }} placeholder="Name of the qualification" aria-label="What expires, in your words" maxLength={60} style={{ width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '8px' }} />
          )}
          <Collapse open={!never}><DatePicker className="cp-input" style={{ fontSize: 12 }} value={date} onChange={v => { setDate(v); setError('') }} aria-label="Expiry date" /></Collapse>
          <button type="button" onClick={() => { setNever(n => !n); setError('') }} aria-pressed={never} className={`cp-btn${never ? ' active' : ''}`} style={{ boxShadow: 'var(--cp-key)', letterSpacing: '0.1em' }}>{never ? '✓ ' : ''}NO EXPIRY</button>
          {error && <span role="alert" style={{ fontFamily: mono, fontSize: 10.5, color: 'var(--cp-red)' }}>{error}</span>}
          <button type="button" onClick={add} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)', letterSpacing: '0.1em' }}>ADD</button>
        </div>
      </Sheet>
    </div>
  )
}
