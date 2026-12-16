import { layoutClips, type Project } from '@trimo/core'

export function diffProjects(before: Project, after: Project) {
  const groups = [
    'clips',
    'texts',
    'overlays',
    'audioClips',
    'markers',
    'filters',
  ] as const
  return {
    groups: groups.map((group) => {
      const a = new Map((before[group] ?? []).map((x) => [x.id, x])),
        b = new Map((after[group] ?? []).map((x) => [x.id, x]))
      return {
        group,
        added: [...b.keys()].filter((id) => !a.has(id)),
        removed: [...a.keys()].filter((id) => !b.has(id)),
        changed: [...b.keys()].filter(
          (id) =>
            a.has(id) && JSON.stringify(a.get(id)) !== JSON.stringify(b.get(id))
        ),
        orderChanged:
          JSON.stringify([...a.keys()].filter((id) => b.has(id))) !==
          JSON.stringify([...b.keys()].filter((id) => a.has(id))),
      }
    }),
    canvasChanged:
      JSON.stringify(before.canvas) !== JSON.stringify(after.canvas),
    backgroundChanged:
      JSON.stringify(before.background) !== JSON.stringify(after.background),
    audioTracksChanged:
      JSON.stringify(before.audioTracks) !==
        JSON.stringify(after.audioTracks) ||
      before.mainTrackMuted !== after.mainTrackMuted,
    assetsChanged:
      JSON.stringify(before.assets) !== JSON.stringify(after.assets),
    lutsChanged: JSON.stringify(before.luts) !== JSON.stringify(after.luts),
  }
}

export const editChanges = (before: Project, after: Project) => {
  const diff = diffProjects(before, after)
  const oldClips = new Map(
    layoutClips(before.clips).map((clip) => [clip.id, clip])
  )
  return {
    ...diff,
    groups: diff.groups.filter(
      (group) =>
        group.orderChanged ||
        group.added.length > 0 ||
        group.removed.length > 0 ||
        group.changed.length > 0
    ),
    shiftedClips: layoutClips(after.clips).flatMap((clip) => {
      const old = oldClips.get(clip.id)
      return old && (old.startUs !== clip.startUs || old.endUs !== clip.endUs)
        ? [clip.id]
        : []
    }),
    addedAssets: Object.keys(after.assets).filter(
      (id) => !(id in before.assets)
    ),
    removedAssets: Object.keys(before.assets).filter(
      (id) => !(id in after.assets)
    ),
  }
}
