import { describe, it, expect } from 'vitest'
import { EXPIRY_ITEMS, iconFor } from './expiryItems.js'

const DRAWN = ['approach', 'edto', 'fuel', 'seat', 'altitude', 'upset', 'landing', 'takeoff', 'check', 'instrument', 'licence', 'door', 'shield', 'shieldcheck', 'medical', 'passport', 'id', 'crm', 'pass', 'hazard', 'fire', 'sep', 'elp', 'generic']

describe('expiryItems', () => {
  it('every item has a unique code and a drawn icon', () => {
    expect(new Set(EXPIRY_ITEMS.map(i => i.code)).size).toBe(EXPIRY_ITEMS.length)
    for (const i of EXPIRY_ITEMS) expect(DRAWN).toContain(i.icon)
  })
  it('finds the icon from the picked item, the exact name, a plain word, else generic', () => {
    expect(iconFor({ item: 'PASS', text: 'whatever' })).toBe('passport')
    expect(iconFor({ text: 'Dangerous Goods' })).toBe('hazard')
    expect(iconFor({ text: 'my medical renewal' })).toBe('medical')
    expect(iconFor({ text: 'Gym card' })).toBe('generic')
  })
})
