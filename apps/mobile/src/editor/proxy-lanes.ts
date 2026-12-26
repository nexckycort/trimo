type Job<Item> = {
  item: Item
  solo: boolean
  resolve: (uri: string) => void
  reject: (error: unknown) => void
}

export const createProxyLanes = <Item>(options: {
  runAlone: (task: () => Promise<void>) => Promise<void>
  build: (item: Item) => Promise<string>
  canPair: (item: Item) => boolean
}) => {
  const pending: Job<Item>[] = []
  const state = {
    pairing: false,
    solos: 0,
    second: undefined as Promise<void> | undefined,
  }

  const take = (fits: (job: Job<Item>) => boolean) => {
    const index = pending.findIndex(fits)
    return index < 0 ? undefined : pending.splice(index, 1)[0]
  }

  const enqueue = (job: Job<Item>) => {
    pending.push(job)
    void options.runAlone(buildNext)
  }

  const retryAlone = (job: Job<Item>) => {
    state.solos += 1
    enqueue({ ...job, solo: true })
  }

  const buildNext = async () => {
    const job = take((candidate) => candidate.solo) ?? take(() => true)
    if (!job) return
    if (!job.solo) {
      await options
        .build(job.item)
        .then(job.resolve, (error) =>
          state.second ? retryAlone(job) : job.reject(error)
        )
      return
    }
    await state.second
    await options.build(job.item).then(job.resolve, job.reject)
    state.solos -= 1
    fillSecond()
  }

  const fillSecond = () => {
    if (!state.pairing || state.second || state.solos > 0) return
    const job = take((candidate) => options.canPair(candidate.item))
    if (!job) return
    state.second = options
      .build(job.item)
      .then(job.resolve, () => retryAlone(job))
      .then(() => {
        state.second = undefined
        fillSecond()
      })
  }

  return {
    run: (item: Item) =>
      new Promise<string>((resolve, reject) => {
        enqueue({ item, solo: false, resolve, reject })
        fillSecond()
      }),
    pair: (pairing: boolean) => {
      state.pairing = pairing
      fillSecond()
    },
  }
}
