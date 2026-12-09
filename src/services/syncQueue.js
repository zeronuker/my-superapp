// One line for every cloud upload the user starts: the row SYNC buttons of the Saved Briefings and Duty Log
// lists, and Settings' SYNC. A tap joins the line and the uploads go one at a time, in the order tapped.
// Never two at once: the server stores the duty logs as ONE list (it reads it, changes one log and writes it
// all back), so two logs sent together could lose one of them. Lives outside React, so it keeps going when
// the user switches tabs; it is not saved, so closing the app drops what was still waiting.
//
// A job: { key, kind, run } — key 'b:<saveId>' | 'l:<logId>' | 'all', kind 'briefing' | 'log' | 'all'.
export function createSyncQueue() {
  let running = null          // the job being sent
  let waiting = []            // jobs in line, oldest first
  let error = { briefing: '', log: '', all: '' }
  let state = { running: null, waiting: [], error }
  const listeners = new Set()

  const emit = () => {
    state = { running: running?.key ?? null, waiting: waiting.map(j => j.key), error }
    listeners.forEach(l => l())
  }

  async function next() {
    if (running || !waiting.length) return
    running = waiting.shift()
    emit()
    try {
      await running.run()
    } catch (e) {
      error = { ...error, [running.kind]: e?.message || 'sync failed' }
      // This device no longer owns the code: everything still waiting would be refused the same way.
      if (e?.status === 403) waiting = []
    }
    running = null
    emit()
    next()
  }

  return {
    enqueue(job) {
      if (running?.key === job.key || waiting.some(j => j.key === job.key)) return
      if (error[job.kind]) error = { ...error, [job.kind]: '' }
      waiting = [...waiting, job]
      emit()
      next()
    },
    // Takes a job out of the line; the one being sent cannot be stopped.
    cancel(key) {
      if (!waiting.some(j => j.key === key)) return
      waiting = waiting.filter(j => j.key !== key)
      emit()
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const syncQueue = createSyncQueue()
