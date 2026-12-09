import { useSyncExternalStore } from 'react'
import { syncQueue } from './syncQueue'

// The sync line's state for a component: { running, waiting, error }.
export const useSyncQueue = () => useSyncExternalStore(syncQueue.subscribe, syncQueue.getState)
