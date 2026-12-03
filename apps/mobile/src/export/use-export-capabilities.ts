import type { Project } from '@trimo/core'
import { useEffect, useState } from 'react'
import { type ExportCapabilities, TrimoEngine } from 'trimo-engine'

const UNKNOWN: ExportCapabilities = { hevc: false, maxFrameRate: 0 }

export const useExportCapabilities = (project: Project) => {
  const [capabilities, setCapabilities] = useState(UNKNOWN)

  useEffect(() => {
    const uris = [...project.clips, ...project.overlays].flatMap((item) => {
      const asset = project.assets[item.assetId]
      return asset?.kind === 'video' ? [asset.uri] : []
    })
    void TrimoEngine.exportCapabilities([...new Set(uris)]).then(
      setCapabilities,
      () => setCapabilities(UNKNOWN)
    )
  }, [project])

  return capabilities
}
