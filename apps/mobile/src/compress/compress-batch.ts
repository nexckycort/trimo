export const compressBatch = async <Video, Result>(
  videos: readonly Video[],
  completed: readonly Result[],
  compress: (video: Video, index: number) => Promise<Result>
) => {
  const results = [...completed]
  const next = async (): Promise<void> => {
    const video = videos[results.length]
    if (video === undefined) return
    results.push(await compress(video, results.length))
    return next()
  }
  try {
    await next()
    return { tag: 'Done', results } as const
  } catch (error) {
    return { tag: 'Interrupted', results, error } as const
  }
}
