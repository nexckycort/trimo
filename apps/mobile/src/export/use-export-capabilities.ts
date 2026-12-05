import type { Project } from '@trimo/core'
import { useEffect, useState } from 'react'
import { type ExportCapabilities, TrimoEngine } from 'trimo-engine'

const UNKNOWN: ExportCapabilities = { hevc: false, maxFrameRate: 0 }

export const useExportCapabilities = (project: Project, wanted: boolean) => {
  const [capabilities, setCapabilities] = useState(UNKNOWN)
  const sources = [
    ...new Set(
      [...project.clips, ...project.overlays].flatMap((item) => {
        const asset = project.assets[item.assetId]
        return asset?.kind === 'video' ? [asset.uri] : []
      })
    ),
  ].join('\n')

  useEffect(() => {
    if (wanted)
      void TrimoEngine.exportCapabilities(
        sources ? sources.split('\n') : []
      ).then(setCapabilities, () => setCapabilities(UNKNOWN))
  }, [sources, wanted])

  return capabilities
}
