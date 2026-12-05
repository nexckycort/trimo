import { moveAudioClip, trimAudioClip, trimClip } from '@trimo/core'
import { useEffect } from 'react'
import { TrimoEngine } from 'trimo-engine'
import { useEditor, useProject } from './editor-store'
import { Timeline } from './timeline/timeline'
import { useTimelineZoom } from './timeline/use-timeline-zoom'
import type { Playback } from './use-playback'

export function EditorTimeline({ playback }: { playback: Playback }) {
  const project = useProject()
  const selectedClipId = useEditor((state) => state.selectedClipId)
  const selectedAudioClipId = useEditor((state) => state.selectedAudioClipId)
  const edit = useEditor((state) => state.edit)
  const select = useEditor((state) => state.select)
  const selectAudio = useEditor((state) => state.selectAudio)
  const zoom = useTimelineZoom()

  useEffect(() => TrimoEngine.traceEnd('edit'))

  return (
    <Timeline
      project={project}
      playback={playback}
      zoom={zoom}
      selectedClipId={selectedClipId}
      onSelect={select}
      onTrim={(clipId, edge, deltaUs) =>
        edit((current) => trimClip(current, clipId, edge, deltaUs))
      }
      selectedAudioClipId={selectedAudioClipId}
      onSelectAudio={selectAudio}
      onMoveAudio={(audioClipId, startUs) =>
        edit((current) => moveAudioClip(current, audioClipId, startUs))
      }
      onTrimAudio={(audioClipId, edge, deltaUs) =>
        edit((current) => trimAudioClip(current, audioClipId, edge, deltaUs))
      }
    />
  )
}
