import { useState } from 'react'
import DatePicker from '@brand/DatePicker'
import { daysLeft, band, yearShare, sortByDate, expiryError } from '../../../utils/expiry'
import { Card, Label } from './ui'

const mono = 'var(--cb-font-mono)'
const COLOR = { green: 'var(--cp-green)', amber: 'var(--cp-yellow)', red: 'var(--cp-red)', expired: 'var(--cp-red)' }

function Row({ e, today, leaving, onRemove }) {
  const days = daysLeft(e.date, today)
  const b = band(days)
  const color = COLOR[b]
  return (
    <div className={`cp-roster-pop${leaving ? ' is-closing' : ''}`} style={{
      display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr) 28px', alignItems: 'center', gap: 10, padding: '10px 10px 10px 12px', marginBottom: 6,
      border: '1px solid var(--cp-border)', borderLeft: `4px solid ${color}`, borderRadius: 4, background: 'var(--cp-bg2)',
    }}>
      <div style={{ textAlign: 'center', fontFamily: mono, color }}>
        <div style={{ fontSize: 22, fontWeight: 500, lineHeight: 1 }}>{Math.abs(days)}</div>
        <div style={{ fontSize: 8.5, letterSpacing: '0.12em', marginTop: 3 }}>{b === 'expired' ? 'DAYS AGO' : days === 1 ? 'DAY LEFT' : 'DAYS LEFT'}</div>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontFamily: mono, fontSize: 12, color: 'var(--cp-txt)', overflowWrap: 'anywhere' }}>{e.text}</div>
        <div style={{ fontFamily: mono, fontSize: 10, color: 'var(--cp-dim)', margin: '2px 0 6px' }}>{e.date.slice(8)}/{e.date.slice(5, 7)}/{e.date.slice(0, 4)}</div>
        <div style={{ height: 4, background: 'var(--cp-bg3)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${yearShare(days) * 100}%`, background: color, transition: 'width var(--cp-dur) var(--cb-ease)' }} />
        </div>
      </div>
      <button onClick={() => onRemove(e.id)} aria-label={`Remove ${e.text}`} style={{ width: 28, height: 28, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--cp-dim)', fontSize: 18, lineHeight: 1, padding: 0 }}>×</button>
    </div>
  )
}

// Your own expiry dates (licence, medical, passport ...), typed in by hand, soonest first.
export default function ExpiryTab({ list, today, leavingId, onAdd, onRemove }) {
  const [text, setText] = useState('')
  const [date, setDate] = useState('')
  const [error, setError] = useState('')
  const add = () => {
    const msg = expiryError(text, date)
    setError(msg)
    if (msg) return
    onAdd(text, date)
    setText(''); setDate('')
  }
  return (
    <div>
      <Card>
        <Label>Add an expiry</Label>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, marginBottom: 8 }}>
          <input className="cp-input" value={text} onChange={e => { setText(e.target.value); setError('') }} placeholder="Medical" aria-label="What expires" maxLength={60} style={{ minWidth: 0, fontSize: 11, padding: '6px 7px' }} />
          <DatePicker className="cp-input" style={{ fontSize: 11, paddingTop: 6, paddingBottom: 6, paddingLeft: 7 }} value={date} onChange={v => { setDate(v); setError('') }} aria-label="Expiry date" />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={add} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)', letterSpacing: '0.1em', flexShrink: 0, minWidth: 80 }}>+ ADD</button>
          {error && <span role="alert" style={{ fontFamily: mono, fontSize: 10.5, color: 'var(--cp-red)' }}>{error}</span>}
        </div>
      </Card>
      {list.length === 0
        ? <div style={{ fontFamily: mono, fontSize: 11, color: 'var(--cp-dim)', lineHeight: 1.6 }}>Nothing yet. Add a licence, medical or passport date and the days left show here.</div>
        : sortByDate(list).map(e => <Row key={e.id} e={e} today={today} leaving={leavingId === e.id} onRemove={onRemove} />)}
    </div>
  )
}
