// Timing for the live member list. No React and no app imports, so node:test can load it.

type Page = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>
type Options = {
  page: Page
  every: number
  /** Milliseconds until the first run, for data that was already some seconds old when the page opened. */
  firstIn: number
  run: () => Promise<unknown>
}

/**
 * Runs `run` every `every` ms while the page is visible, and never twice at once. Hiding the page stops it;
 * showing it again runs at once when a run is overdue. Returns a function that ends it.
 */
export function pollWhileVisible({ page, every, firstIn, run }: Options): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let nextAt = Date.now() + firstIn
  let running = false
  let stopped = false

  const plan = () => {
    clearTimeout(timer)
    if (stopped || running || page.visibilityState !== 'visible') return
    timer = setTimeout(start, Math.max(0, nextAt - Date.now()))
  }
  const done = () => {
    running = false
    nextAt = Date.now() + every
    plan()
  }
  const start = () => {
    running = true
    run().then(done, done)
  }

  page.addEventListener('visibilitychange', plan)
  plan()
  return () => {
    stopped = true
    clearTimeout(timer)
    page.removeEventListener('visibilitychange', plan)
  }
}

/** Rejects when `work` takes longer than `ms`, so a lost connection shows as a failure instead of waiting forever. */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`No answer within ${ms} ms`)), ms)
  })
  return Promise.race([work, limit]).finally(() => clearTimeout(timer))
}
