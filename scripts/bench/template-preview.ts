import { basename } from 'node:path'

const files = Bun.argv.slice(2)
if (!files.length) throw new Error('Pass atrace files from templates.e2e.ts')

const analyze = async (file: string) => {
  const raw = await Bun.file(file).text()
  const pid = /S\|(\d+)\|trimo:open-project\|/.exec(raw)?.[1]
  if (!pid) throw new Error(`Missing project open in ${file}`)
  const events = Array.from(
    raw.matchAll(/(\d+\.\d+): tracing_mark_write: ([BSF])\|(\d+)\|([^|\n]+)/g)
  ).filter((match) => match[3] === pid)
  const times = (phase: string, name: string) =>
    events
      .filter((match) => match[2] === phase && match[4] === name)
      .map((match) => Number(match[1]) * 1000)
  const taps = times('B', "FabricEventEmitter.receiveEvent('topTouchEnd')")
  const opens = times('S', 'trimo:open-project')
  if (
    taps.length !== 14 ||
    opens.length !== 3 ||
    opens[1] < taps[6] ||
    opens[1] >= taps[7] ||
    opens[2] < taps[12] ||
    opens[2] >= taps[13]
  )
    throw new Error(`Unexpected template navigation in ${file}`)
  const next = taps[6]
  const window = (phase: string, name: string) =>
    times(phase, name).filter((time) => time >= next && time < next + 2000)
  const proxyTimes = (phase: string) =>
    times(phase, 'trimo:proxy').filter(
      (time) => time >= taps[5] && time < next + 2000
    )
  const proxyStarts = proxyTimes('S')
  const proxyEnds = proxyTimes('F')
  if (
    proxyStarts.length !== 2 ||
    proxyEnds.length !== 2 ||
    proxyStarts[0] > proxyEnds[0] ||
    proxyEnds[0] > proxyStarts[1] ||
    proxyStarts[1] > proxyEnds[1]
  )
    throw new Error(
      `Expected two serial transcodes for the template in ${file}`
    )
  const starts = window('S', 'trimo:timeline')
  const ends = window('F', 'trimo:timeline')
  if (
    !starts.length ||
    starts.length !== ends.length ||
    starts.some(
      (start, index) =>
        start > ends[index] || (index > 0 && start < ends[index - 1])
    ) ||
    window('S', 'trimo:seek-timeout').length
  )
    throw new Error(`Incomplete or timed out template preview in ${file}`)
  return {
    file: basename(file),
    builds: window('B', 'trimo:composition-build').length,
    startedBeforeNext: proxyStarts.filter((time) => time < next).length,
    proxiesDoneMs: (proxyEnds[1] - next).toFixed(1),
    firstMs: (ends[0] - next).toFixed(1),
    lastMs: (ends[ends.length - 1] - next).toFixed(1),
    selectMs: (taps[7] - next).toFixed(1),
  }
}

console.table(await Promise.all(files.map(analyze)))
