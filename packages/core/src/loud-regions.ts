export type LoudRegion = {
  startUs: number
  loudestAtUs: number
  momentaryLufs: number
}

export const createLoudRegions = (rate: number, limit = 8) => {
  const sections = new Map<number, LoudRegion>()
  const windowFrames = 4 * Math.round(rate / 10)
  return {
    add(lufs: number, endFrame: number) {
      const frame = Math.max(0, endFrame - windowFrames)
      const startUs = Math.floor(frame / rate) * 1_000_000
      const section = sections.get(startUs)
      if (section && section.momentaryLufs >= lufs) return
      const loudestAtUs = Math.round((frame * 1_000_000) / rate)
      if (!section) {
        sections.set(startUs, { startUs, loudestAtUs, momentaryLufs: lufs })
        return
      }
      section.loudestAtUs = loudestAtUs
      section.momentaryLufs = lufs
    },
    finish(): LoudRegion[] {
      return [...sections.values()]
        .sort(
          (a, b) => b.momentaryLufs - a.momentaryLufs || a.startUs - b.startUs
        )
        .slice(0, limit)
    },
  }
}
