export const withMediaJob = <T>(run: () => Promise<T>, signal?: AbortSignal) =>
  navigator.locks.request('trimo-media-job', signal ? { signal } : {}, run)
