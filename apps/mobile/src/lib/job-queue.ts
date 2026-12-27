export type JobPriority = 'user' | 'preview' | 'detail' | 'proxy'

const RANKS: Record<JobPriority, number> = {
  user: 0,
  preview: 1,
  detail: 2,
  proxy: 3,
}

type Job = { rank: number; run: () => Promise<void> }

export const createJobQueue = () => {
  const pending: Job[] = []
  const state = { running: false, held: false }

  const next = () =>
    pending.reduce<Job | undefined>(
      (best, job) =>
        (state.held && job.rank > 0) || (best && best.rank <= job.rank)
          ? best
          : job,
      undefined
    )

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
    run: <T>(priority: JobPriority, task: () => Promise<T>) =>
      new Promise<T>((resolve, reject) => {
        pending.push({
          rank: RANKS[priority],
          run: () => Promise.resolve().then(task).then(resolve, reject),
        })
        drain()
      }),
    hold: (held: boolean) => {
      state.held = held
      drain()
    },
  }
}

export const backgroundJobs = createJobQueue()

export const thumbnailJobs = createJobQueue()

export const holdBackgroundWork = (held: boolean) => {
  backgroundJobs.hold(held)
  thumbnailJobs.hold(held)
}
