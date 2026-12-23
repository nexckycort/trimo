import { layoutClips, type CaptionWord, type Project } from '@trimo/core'

export const transcriptClips = (
  project: Project,
  assetId: string,
  words: readonly CaptionWord[]
) => {
  const placements = layoutClips(project.clips).flatMap((clip) => {
    if (clip.assetId === assetId)
      return [{ ...clip, backwards: Boolean(clip.reversed) }]
    if (clip.reversed?.assetId !== assetId) return []
    return [
      {
        ...clip,
        inUs: clip.reversed.outUs - clip.outUs,
        outUs: clip.reversed.outUs - clip.inUs,
        backwards: false,
      },
    ]
  })
  return [
    ...placements,
    ...project.audioClips
      .filter((clip) => clip.assetId === assetId)
      .map((clip) => ({ ...clip, speed: clip.speed ?? 1, backwards: false })),
    ...project.overlays
      .filter((clip) => clip.assetId === assetId)
      .map((clip) => ({ ...clip, speed: 1, backwards: false })),
  ].map((clip) => {
    const at = (time: number) =>
      clip.startUs +
      Math.round(
        (clip.backwards ? clip.outUs - time : time - clip.inUs) / clip.speed
      )
    const mapped = words.flatMap((word, wordIndex) => {
      const start = Math.max(word.startUs, clip.inUs)
      const end = Math.min(word.endUs, clip.outUs)
      if (start >= end) return []
      return [
        {
          wordIndex,
          startUs: at(clip.backwards ? end : start),
          endUs: at(clip.backwards ? start : end),
        },
      ]
    })
    return {
      clipId: clip.id,
      words: clip.backwards ? mapped.reverse() : mapped,
    }
  })
}
