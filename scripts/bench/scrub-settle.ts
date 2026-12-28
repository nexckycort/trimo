import { basename } from 'node:path'

const cached = Bun.argv[2] === '--cached-matrix'
const burst = Bun.argv[2] === '--uhd-burst'
const uhd = burst || Bun.argv[2] === '--uhd-long'
const expectedReleases = burst ? 30 : 5
const files = Bun.argv.slice(cached || uhd ? 3 : 2)
if (!files.length) throw new Error('Pass one or more Android atrace files')

const releases = async (path: string) => {
  const text = await Bun.file(path).text()
  let timelinePid: string | undefined
  if (cached) {
    const timelines = Array.from(
      text.matchAll(
        /tracing_mark_write: ([SF])\|(\d+)\|trimo:timeline\|(-?\d+)/g
      )
    )
    const [start, end] = timelines
    if (
      timelines.length !== 2 ||
      start?.[1] !== 'S' ||
      end?.[1] !== 'F' ||
      start[2] !== end[2] ||
      start[3] !== end[3] ||
      text.includes('trimo:proxy|')
    )
      throw new Error(`Expected one timeline and no proxy transcodes: ${path}`)
    timelinePid = start[2]
  }
  if (uhd) {
    const processes = new Set(
      Array.from(
        text.matchAll(/tracing_mark_write: [SF]\|(\d+)\|trimo:scrub-settle\|/g),
        (match) => match[1]
      )
    )
    if (processes.size !== 1)
      throw new Error(`Expected one scrubbing process: ${path}`)
    timelinePid = [...processes][0]
  }
  let proxyStarted = false
  let proxyFinished = false
  let earlyTimeouts = 0
  let settling = false
  const seeks: number[] = []
  const active = new Map<string, number>()
  const timeouts = new Set<string>()
  const results: {
    total: number
    pending: number | null
    followUp: number
    timeout: boolean
  }[] = []
  const events =
    /(\d+\.\d+): tracing_mark_write: ([SF])\|(\d+)\|trimo:(seek|scrub-settle|seek-timeout|proxy)\|(-?\d+)/g
  const next = new Map<string, number>()
  for (const match of text.matchAll(events)) {
    const time = Number(match[1]) * 1000
    const pid = match[3]
    if (uhd && pid !== timelinePid) continue
    if (match[4] === 'proxy') {
      if (match[2] === 'S') proxyStarted = true
      if (match[2] === 'F') proxyFinished = true
      continue
    }
    if (cached && pid !== timelinePid)
      throw new Error(`Mixed processes: ${path}`)
    const key = `${pid}:${match[4]}:${match[5]}`
    if (match[2] === 'S') {
      if (active.has(key)) throw new Error(`Duplicate start in ${path}: ${key}`)
      if (match[4] === 'scrub-settle') {
        settling = true
        next.delete(pid)
        if (!uhd) timeouts.delete(pid)
      }
      if (match[4] === 'seek-timeout') {
        if (uhd && !settling && results.length < expectedReleases)
          earlyTimeouts += 1
        timeouts.add(pid)
      }
      if (match[4] === 'seek' && !next.has(pid)) next.set(pid, time)
      active.set(key, time)
      continue
    }
    const start = active.get(key)
    if (start === undefined)
      throw new Error(`Unpaired event in ${path}: ${key}`)
    active.delete(key)
    if (match[4] === 'seek') seeks.push(time - start)
    if (match[4] !== 'scrub-settle') continue
    settling = false
    if (uhd && (!proxyStarted || proxyFinished))
      throw new Error(`Expected an unfinished first proxy: ${path}`)
    const issued = next.get(pid)
    results.push({
      timeout: timeouts.has(pid),
      total: time - start,
      pending: issued === undefined ? null : issued - start,
      followUp: issued === undefined ? 0 : time - issued,
    })
    timeouts.delete(pid)
  }
  if (
    (uhd && (results.length !== expectedReleases || active.size !== 0)) ||
    (burst && seeks.length !== expectedReleases) ||
    !results.length ||
    (cached && (results.length !== 3 || active.size !== 0)) ||
    [...active.keys()].some((key) => key.includes('scrub-settle'))
  )
    throw new Error(`Incomplete release trace: ${path}`)
  return {
    seeks,
    earlyTimeouts,
    rows: results.map((sample) => ({ file: basename(path), ...sample })),
  }
}

const traces = await Promise.all(files.map(releases))
const rows = traces.flatMap((trace) => trace.rows)
const seeks = traces.flatMap((trace) => trace.seeks)
const median = (values: number[]) => {
  const sorted = values.sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
const successful = rows.filter((row) => !row.timeout)
const queued = successful.flatMap((row) =>
  row.pending === null ? [] : [{ pending: row.pending, followUp: row.followUp }]
)
console.table(
  rows.map(({ file, total, pending, followUp, timeout }) => ({
    timeout,
    file,
    total: total.toFixed(1),
    pending: pending?.toFixed(1) ?? '—',
    followUp: followUp.toFixed(1),
  }))
)
console.log({
  seeks: seeks.length,
  ...(burst && {
    firstThreeSeekMediansMs: [0, 1, 2].map((index) =>
      median(traces.map((trace) => trace.seeks[index]!)).toFixed(1)
    ),
  }),
  seekMedianMs: seeks.length ? median(seeks).toFixed(1) : null,
  releases: rows.length,
  ...(uhd && {
    beforeReleaseTimeouts: traces.reduce((sum, t) => sum + t.earlyTimeouts, 0),
  }),
  timeoutMarkers: rows.filter((row) => row.timeout).length,
  within100: rows.filter((row) => !row.timeout && row.total <= 100).length,
  successfulMedianMs: successful.length
    ? median(successful.map((row) => row.total)).toFixed(1)
    : null,
  queued: queued.length,
  queuedWaitMs: queued.length
    ? median(queued.map((row) => row.pending)).toFixed(1)
    : null,
  queuedSeekMs: queued.length
    ? median(queued.map((row) => row.followUp)).toFixed(1)
    : null,
})
