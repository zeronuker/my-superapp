/**
 * Navigation chrome — the launcher only:
 *   Home        → FAVOURITES row (small tiles you pin with the star) + every tool in its group as big cards (LauncherGrid)
 *   inside tool → slim bar: a home icon, and the tool's name with a menu to jump to any other tool (LauncherBar)
 */

import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import BrandBanner from '@brand/BrandBanner'
import SettingsIcon from '@brand/SettingsIcon'
import { TabIcon } from './TabIcon'
import { usePresence, animDurationMs } from '../useTransitionAnim'
import { showAlert } from '../alertBus'
import { useScrollLock } from '../useScrollLock'
import { toggleFavourite, MAX_FAVOURITES } from '../utils/favourites'

// Category map for the launcher and the tool switcher. New modules must be added to a group here
// to appear. `iconId` points at a representative member so image icon sets reuse that tool's artwork
// for the group header.
export const NAV_GROUPS = [
  { id: 'calc', label: 'CALCULATOR(s)', icon: '🔢',  iconId: 'calculator', members: ['calculator', 'convert', 'interpolation'] },
  { id: 'avdata', label: 'FLIGHT DATA', icon: '🗃️', iconId: 'metartaf', members: ['metartaf', 'notam', 'sigmet', 'briefing', 'satellite', 'gatefinder'] },
  { id: 'avops',  label: 'FLIGHT OPERATIONS', icon: '📡', iconId: 'flight',   members: ['ftl', 'b737perf', 'dutylog', 'roster'] },
  { id: 'misc', label: 'MISCELLANEOUS', icon: '🧰',  iconId: 'worldtime',  members: ['currency', 'worldtime', 'prayer'] },
]

// NAV_GROUPS with each group's tools filled in, plus an OTHER group for any tool not listed in one.
function groupsOf(calcs) {
  const byId = Object.fromEntries(calcs.map(c => [c.id, c]))
  const groupedIds = new Set(NAV_GROUPS.flatMap(g => g.members))
  return [
    ...NAV_GROUPS
      .map(g => ({ ...g, calcs: g.members.map(id => byId[id]).filter(Boolean) }))
      .filter(g => g.calcs.length > 0),
    ...(calcs.some(c => !groupedIds.has(c.id))
      ? [{ id: 'other', label: 'OTHER', icon: '⋯', calcs: calcs.filter(c => !groupedIds.has(c.id)) }]
      : []),
  ]
}

function StarIcon({ on }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill={on ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" />
    </svg>
  )
}

// One tool tile. The star is a sibling of the open button (a button cannot sit inside a button).
// `iconSize`: 52 on the big group cards, 28 on the small favourites tiles.
function Tile({ calc, pinned, closing, delay = 0, iconSize, onOpen, onStar }) {
  return (
    <div className={`cp-launch-tile cp-launch-in${closing ? ' is-closing' : ''}`}
      style={closing ? undefined : { animationDelay: `${delay}ms` }}>
      <button type="button" className="cp-launch-card" onClick={() => onOpen(calc.id)}>
        <TabIcon id={calc.id} emoji={calc.icon} size={iconSize} />
        <span className="cp-launch-name">{calc.name.toUpperCase()}</span>
      </button>
      <button type="button" className={`cp-star${pinned ? ' on' : ''}`} aria-pressed={pinned}
        aria-label={`${pinned ? 'Unpin' : 'Pin'} ${calc.name}`} onClick={() => onStar(calc.id)}>
        <StarIcon on={pinned} />
      </button>
    </div>
  )
}

function GroupHead({ icon, label }) {
  return (
    <div className="cp-launch-head">
      {icon}
      {label}
      <div style={{ flex: 1, height: 1, background: 'var(--cp-border2)' }} />
    </div>
  )
}

// ── Launcher: home grid ───────────────────────────────────────────────────────
export function LauncherGrid({ calcs, favourites, onFavourites, onSelect }) {
  const [closingId, setClosingId] = useState(null)
  const byId = Object.fromEntries(calcs.map(c => [c.id, c]))
  const groups = groupsOf(calcs)
  const pinned = favourites.filter(id => byId[id]) // an id with no tool any more is dropped on the next change

  const star = (id) => {
    if (closingId === id) return
    const { list, full } = toggleFavourite(pinned, id)
    if (full) { showAlert(`Up to ${MAX_FAVOURITES} favourites. Unpin one first.`); return }
    const ms = list.length < pinned.length ? animDurationMs() : 0
    if (!ms) { onFavourites(list); return }
    setClosingId(id) // the favourites tile animates out first, then goes
    setTimeout(() => { setClosingId(null); onFavourites(list) }, ms)
  }
  const isPinned = id => pinned.includes(id) && closingId !== id

  let idx = 0
  return (
    <div className="cp-launcher">
      <section className="cp-launch-group">
        <GroupHead icon={<span style={{ color: 'var(--cp-acc)', display: 'flex' }}><StarIcon on /></span>} label="FAVOURITES" />
        {pinned.length ? (
          <div className="cp-fav-grid">
            {pinned.map(id => (
              <Tile key={id} calc={byId[id]} pinned={isPinned(id)} closing={closingId === id} iconSize={28}
                onOpen={onSelect} onStar={star} />
            ))}
          </div>
        ) : (
          <div className="cp-fav-empty cp-launch-in">Tap the star on a tool to pin it here</div>
        )}
      </section>

      {groups.map(group => (
        <section key={group.id} className="cp-launch-group">
          <GroupHead icon={<TabIcon id={group.iconId} emoji={group.icon} size={24} />} label={group.label} />
          <div className="cp-launcher-grid">
            {group.calcs.map(calc => (
              <Tile key={calc.id} calc={calc} pinned={isPinned(calc.id)} delay={Math.min(idx++, 14) * 30} iconSize={52}
                onOpen={onSelect} onStar={star} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

// The top row. Inside a tool: a home icon on the left and the tool's name on the right with a menu of every tool.
// With the title bar hidden (barHidden) the row also carries the logo (tap: show the title bar) and Settings, in
// the order logo, home, settings ... tool menu. The logo and Settings slide in and out (index.css .cp-rowextra).
// The row only exists inside a tool; the launcher home always shows the full title bar.
export function LauncherBar({ calc, calcs, onHome, onSelect, onShowBar, onSettings, updateAvailable }) {
  const [open, setOpen] = useState(false)
  const presence = usePresence(open)
  const btnRef = useRef(null)
  const menuRef = useRef(null)
  const scrimRef = useRef(null)
  useScrollLock(presence.mounted)
  // Esc, or a tap anywhere outside the menu and its button, closes it. On the page the tap lands on the scrim,
  // which swallows it and closes on click (closing on pointerdown would remove it before the click); the scrim is
  // in <body> because the header's backdrop-filter would trap a fixed element. Taps in the top bar still go through.
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    const onDown = (e) => {
      if (e.target === scrimRef.current || menuRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return
      setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown, true)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown, true)
    }
  }, [open])

  return (
    <nav aria-label="Navigation" className="cp-navrow" style={{
      background: 'var(--cp-bg3)', borderBottom: '1px solid var(--cp-border)',
    }}>
      {/* Side padding is in index.css (.cp-navrow-in) and matches .cp-main, so the buttons line up with the tool card */}
      <div className="cp-navrow-in" style={{ maxWidth: 960, margin: '0 auto', position: 'relative', display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
          <div className="cp-rowextra cp-rowextra-mark">
            <button type="button" className="cp-rowmark" onClick={onShowBar} aria-label="Show title bar" title="Show title bar">
              <span className="cp-rowmark-clip" aria-hidden="true"><BrandBanner /></span>
            </button>
          </div>
          {onHome && (
            <button type="button" onClick={onHome} className="cp-btn cp-rowbtn" aria-label="Home" title="Home">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
                <path d="M3 11 12 3l9 8" /><path d="M5 10v10h5v-6h4v6h5V10" />
              </svg>
            </button>
          )}
          <div className="cp-rowextra cp-rowextra-gear">
            <button type="button" className="cp-btn cp-rowbtn" onClick={onSettings} style={{ position: 'relative' }}
              title={updateAvailable ? 'Settings · update available' : 'Settings'} aria-label="Open settings">
              <SettingsIcon size={16} />
              {updateAvailable && (
                <span style={{
                  position: 'absolute', top: -2, right: -2, width: 9, height: 9, borderRadius: '50%',
                  background: 'var(--cp-acc)', border: '1px solid var(--cp-bg2)',
                }} />
              )}
            </button>
          </div>
        </div>
        {calc && (
          <button type="button" ref={btnRef} className="cp-btn cp-switch-btn" aria-haspopup="menu" aria-expanded={open}
            onClick={() => setOpen(o => !o)}>
            <TabIcon id={calc.id} emoji={calc.icon} size={20} />
            <span className="cp-switch-name">{calc.name.toUpperCase()}</span>
            <span aria-hidden="true">▾</span>
          </button>
        )}
        {presence.mounted && (
          <>
            {createPortal(<div ref={scrimRef} className="cp-switch-scrim" aria-hidden="true" onClick={() => setOpen(false)} />, document.body)}
            <div role="menu" ref={menuRef} className={`cp-switch-menu cp-drop-in${presence.closing ? ' is-closing' : ''}`}>
              {groupsOf(calcs).map(group => (
                <div key={group.id}>
                  <div className="cp-switch-head">{group.label}</div>
                  <div className="cp-switch-grid">
                    {group.calcs.map(c => (
                      <button key={c.id} type="button" role="menuitem" aria-current={c.id === calc?.id || undefined}
                        className={`cp-switch-item${c.id === calc?.id ? ' on' : ''}`}
                        onClick={() => { setOpen(false); onSelect(c.id) }}>
                        <TabIcon id={c.id} emoji={c.icon} size={18} />
                        <span>{c.name.toUpperCase()}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </nav>
  )
}
