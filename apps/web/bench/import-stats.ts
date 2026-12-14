export const gapStats = (
  times: readonly number[],
  bounds?: { fromMs: number; toMs: number }
) => {
  const frames = bounds
    ? times.filter((time) => time >= bounds.fromMs && time <= bounds.toMs)
    : times
  const interval = bounds ? [bounds.fromMs, ...frames, bounds.toMs] : frames
  const gaps = interval
    .slice(1)
    .map((time, index) => time - (interval[index] ?? time))
    .sort((a, b) => a - b)
  const at = (fraction: number) =>
    Math.round((gaps[Math.floor(gaps.length * fraction)] ?? 0) * 10) / 10
  const spanMs = (interval.at(-1) ?? 0) - (interval[0] ?? 0)
  return {
    frames: frames.length,
    fps: Math.round((frames.length / Math.max(spanMs, 1)) * 1000 * 10) / 10,
    p50Ms: at(0.5),
    p95Ms: at(0.95),
    maxMs: Math.round((gaps.at(-1) ?? 0) * 10) / 10,
    over20Ms: gaps.filter((gap) => gap > 20).length,
    over33Ms: gaps.filter((gap) => gap > 33.4).length,
  }
}
