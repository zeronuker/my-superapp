import { describe, it, expect, vi, beforeEach } from 'vitest'

const sync = vi.hoisted(() => vi.fn())
vi.mock('../services/briefingSync', () => ({ syncSnapshotCaches: sync }))

import { useCalculatorStore } from './calculatorStore'
import { idbBackend } from '../services/briefingStorage'

const entry = { id: 'c1', name: 'Cloud one', route: { dep: 'WMKK', arr: 'WSSS' }, data: { metars: {} }, savedAt: 1 }

beforeEach(() => { sync.mockClear(); useCalculatorStore.getState().closeBriefing() })

describe('a briefing viewed from the cloud', () => {
  it('opens read-only without touching the METAR/TAF, NOTAM and SIGMET tabs or the saved list', () => {
    useCalculatorStore.getState().openViewedBriefing(entry)
    const { briefing } = useCalculatorStore.getState()
    expect(briefing).toMatchObject({ open: true, savedId: 'c1', viewed: entry })
    expect(briefing.saves.find(b => b.id === 'c1')).toBeUndefined()
    expect(sync).not.toHaveBeenCalled()
  })

  it('fills those tabs only when the NOTAM link pauses it', () => {
    useCalculatorStore.getState().openViewedBriefing(entry)
    useCalculatorStore.getState().pauseBriefing()
    expect(sync).toHaveBeenCalledWith(entry.route, entry.data)
    expect(useCalculatorStore.getState().briefing.open).toBe(false)
  })

  it('an ordinary pause (no cloud copy) fills nothing, and closing forgets the copy', () => {
    useCalculatorStore.getState().pauseBriefing()
    expect(sync).not.toHaveBeenCalled()
    useCalculatorStore.getState().openViewedBriefing(entry)
    useCalculatorStore.getState().closeBriefing()
    expect(useCalculatorStore.getState().briefing.viewed).toBeNull()
  })
})

describe('the Briefing tab\'s unsaved briefing', () => {
  const save = { id: 's1', name: 'One', route: { dep: 'WMKK' }, data: { a: 1 }, savedAt: 1 }
  const state = () => useCalculatorStore.getState()
  beforeEach(() => useCalculatorStore.setState(s => ({ briefing: { ...s.briefing, saves: [save] } })))

  it('comes back after a window briefing opened elsewhere is closed', () => {
    state().openBriefing({ dep: 'OPKC' })
    state().setBriefingData({ b: 2 })
    state().openSavedBriefing('s1')
    expect(state().briefing).toMatchObject({ inPanel: false, savedId: 's1' })
    state().closeBriefing()
    expect(state().briefing).toMatchObject({ open: true, inPanel: true, savedId: null, route: { dep: 'OPKC' }, data: { b: 2 } })
  })

  it('a saved one from the list opens in the tab and closes to nothing', () => {
    state().openSavedBriefing('s1', true)
    expect(state().briefing).toMatchObject({ open: true, inPanel: true })
    state().openSavedBriefing('s1')
    state().closeBriefing()
    expect(state().briefing).toMatchObject({ open: false, route: null, parked: null })
  })
})

describe('setSavedBriefingLink', () => {
  const save = { id: 's1', name: 'One', route: {}, data: {}, savedAt: 1 }
  const saved = () => useCalculatorStore.getState().briefing.saves.find(b => b.id === 's1')
  beforeEach(() => {
    vi.spyOn(idbBackend, 'put').mockResolvedValue()
    useCalculatorStore.setState(s => ({ briefing: { ...s.briefing, saves: [save] } }))
  })

  it('keeps the link on the save, in storage too, and drops it again', async () => {
    await useCalculatorStore.getState().setSavedBriefingLink('s1', { logId: 'L', sectorId: 'x' })
    expect(saved().dutyLink).toEqual({ logId: 'L', sectorId: 'x' })
    expect(idbBackend.put).toHaveBeenLastCalledWith(expect.objectContaining({ id: 's1', dutyLink: { logId: 'L', sectorId: 'x' } }))
    await useCalculatorStore.getState().setSavedBriefingLink('s1', null)
    expect(saved()).not.toHaveProperty('dutyLink')
  })

  it('changes nothing when storage fails or the save is unknown', async () => {
    idbBackend.put.mockRejectedValue(new Error('full'))
    expect(await useCalculatorStore.getState().setSavedBriefingLink('s1', { logId: 'L', sectorId: 'x' })).toEqual({ ok: false })
    expect(saved()).not.toHaveProperty('dutyLink')
    expect(await useCalculatorStore.getState().setSavedBriefingLink('nope', null)).toEqual({ ok: false })
  })
})

describe('attaching a satellite or winds picture', () => {
  const save = { id: 's1', name: 'One', route: {}, data: {}, savedAt: 1 }
  beforeEach(() => {
    vi.spyOn(idbBackend, 'put').mockResolvedValue()
    useCalculatorStore.setState(s => ({ briefing: { ...s.briefing, saves: [save], cloud: { at: 5, synced: { s1: 'One', s2: 'Two' } } } }))
  })

  it('makes only that briefing show SYNC again, for a cloud picture and for a winds picture', async () => {
    await useCalculatorStore.getState().attachSatSnapshot('s1', { image: 'x', takenAt: 1 })
    expect(useCalculatorStore.getState().briefing.cloud.synced).toEqual({ s2: 'Two' })
    useCalculatorStore.setState(s => ({ briefing: { ...s.briefing, cloud: { at: 5, synced: { s1: 'One' } } } }))
    await useCalculatorStore.getState().attachWindSnapshot('s1', { image: 'y', takenAt: 2, fl: 100 })
    expect(useCalculatorStore.getState().briefing.cloud.synced).toEqual({})
  })

  it('leaves the synced mark alone when the picture could not be stored', async () => {
    idbBackend.put.mockRejectedValue(new Error('full'))
    await useCalculatorStore.getState().attachSatSnapshot('s1', { image: 'x', takenAt: 1 })
    expect(useCalculatorStore.getState().briefing.cloud.synced).toEqual({ s1: 'One', s2: 'Two' })
  })
})

describe('removeOfp', () => {
  const save = {
    id: 's1', name: 'One', savedAt: 1, mapSnapshot: 'pic', actual: { ofpNo: '1' }, ofpAt: 2,
    route: { dep: 'WMKK', arr: 'WSSS', routeText: 'A:1:2', flightDetails: { info: { ofpNo: '1' } } },
    data: { routeFixes: [{ name: 'A' }] },
  }
  const saved = () => useCalculatorStore.getState().briefing.saves.find(b => b.id === 's1')
  beforeEach(() => {
    vi.spyOn(idbBackend, 'put').mockResolvedValue()
    useCalculatorStore.setState(s => ({ briefing: { ...s.briefing, saves: [save], savedId: 's1', cloud: { at: 5, synced: { s1: 'One' } } } }))
  })

  it('drops flight details and actual data, keeps the route line and map, and asks for a SYNC', async () => {
    expect(await useCalculatorStore.getState().removeOfp('s1')).toEqual({ ok: true })
    expect(saved().route).toEqual({ dep: 'WMKK', arr: 'WSSS', routeText: 'A:1:2' })
    expect(saved()).not.toHaveProperty('actual')
    expect(saved()).toMatchObject({ mapSnapshot: 'pic', data: save.data })
    expect(saved().ofpAt).toBeGreaterThan(2)
    expect(useCalculatorStore.getState().briefing.route).toEqual(saved().route)
    expect(useCalculatorStore.getState().briefing.cloud.synced).toEqual({})
  })

  it('changes nothing when storage fails', async () => {
    idbBackend.put.mockRejectedValue(new Error('full'))
    expect((await useCalculatorStore.getState().removeOfp('s1')).ok).toBe(false)
    expect(saved()).toBe(save)
  })
})
