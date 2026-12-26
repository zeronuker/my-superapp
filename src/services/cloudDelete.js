// A duty log or briefing deleted here is deleted from the cloud too. The deletion is kept in the duty log store
// until the server has answered, so one made offline (or that failed) goes up later. Only explicit deletes land
// here: nothing is removed from the cloud just because it is missing on this device (an import replaces the lists).

import useDutyLogStore from '../modules/dutylog/store/dutylogStore'
import { useCalculatorStore } from '../store/calculatorStore'
import { deleteLogCopy } from '../modules/dutylog/services/sync'
import { cloudApi } from './briefingCloud'
import { syncQueue } from './syncQueue'

const stillHere = ({ kind, id }) => (kind === 'log' ? useDutyLogStore.getState().logs : useCalculatorStore.getState().briefing.saves)
  .some(x => x.id === id)

export async function sendDelete(item) {
  const { ensureDeviceId, dropCloudDelete } = useDutyLogStore.getState()
  // Back on the device (an import brought it back): leave the cloud copy alone.
  if (!stillHere(item)) {
    try {
      if (item.kind === 'log') await deleteLogCopy(item.code, item.id, ensureDeviceId())
      else await cloudApi.remove(item.code, ensureDeviceId(), item.id)
    } catch (e) {
      // Another device owns the code now: this can never succeed.
      if (e.status === 403) dropCloudDelete(item)
      throw e
    }
  }
  dropCloudDelete(item)
}

// Each waiting deletion joins the app's one sync line, so it never runs beside an upload of the same list.
export function flushCloudDeletes() {
  if (navigator.onLine === false) return
  for (const item of useDutyLogStore.getState().pendingDeletes) {
    syncQueue.enqueue({ key: `d:${item.kind}:${item.id}`, kind: item.kind, run: () => sendDelete(item) })
  }
}

export function startCloudDeletes() {
  useDutyLogStore.subscribe((s, prev) => { if (s.pendingDeletes.length > prev.pendingDeletes.length) flushCloudDeletes() })
  window.addEventListener('online', flushCloudDeletes)
  flushCloudDeletes()
}
