export type JobPriority = 'user' | 'preview' | 'detail' | 'proxy'

const RANKS: Record<JobPriority, number> = {
  user: 0,
  preview: 1,
  detail: 2,
  proxy: 3,
}

type Job = {
  rank: number
  id: string | undefined
  run: () => Promise<void>
}

type Distances = () => ReadonlyMap<string, number>

const NO_DISTANCES: Distances = () => new Map()

const DEFAULT_OWNER = Symbol()

export const createJobQueue = () => {
  const pending: Job[] = []
  const holds = new Set<symbol>()
  const state = { running: false, distances: NO_DISTANCES }

  const next = () => {
    const ready =
      holds.size > 0 ? pending.filter((job) => job.rank === 0) : pending
    const rank = ready.reduce((best, job) => Math.min(best, job.rank), Infinity)
    const urgent = ready.filter((job) => job.rank === rank)
    if (urgent.length < 2) return urgent[0]
    const distances = state.distances()
    const away = (job: Job) =>
      job.id === undefined ? 0 : (distances.get(job.id) ?? Infinity)
    return urgent.reduce((best, job) => (away(job) < away(best) ? job : best))
  }

  const drain = () => {
    const job = state.running ? undefined : next()
    if (!job) return
    pending.splice(pending.indexOf(job), 1)
    state.running = true
    void job.run().then(() => {
      state.running = false
      drain()
    })
  }

  return {
    run: <T>(priority: JobPriority, task: () => Promise<T>, id?: string) =>
      new Promise<T>((resolve, reject) => {
        pending.push({
          rank: RANKS[priority],
          id,
          run: () => Promise.resolve().then(task).then(resolve, reject),
        })
        drain()
      }),
    hold: (held: boolean, owner: symbol = DEFAULT_OWNER) => {
      if (held) {
        holds.add(owner)
        return
      }
      if (!holds.delete(owner) || holds.size > 0) return
      drain()
    },
    sortBy: (distances: Distances) => {
      state.distances = distances
      return () => {
        if (state.distances === distances) state.distances = NO_DISTANCES
      }
    },
  }
}

export const backgroundJobs = createJobQueue()

export const thumbnailJobs = createJobQueue()

export const holdBackgroundWork = (held: boolean, owner?: symbol) => {
  backgroundJobs.hold(held, owner)
  thumbnailJobs.hold(held, owner)
}
