import { useSelector } from '@tanstack/react-store'
import { timelineTextId } from '@trimo/core'
import { useMemo } from 'react'
import { strings } from '@/i18n/strings'
import { addFromBin } from '@/media/bin'
import { MediaBin } from '@/media/media-bin'
import { editorMedia } from './editor-media'
import { holdSaves, initialView, rememberView } from './editor-session'
import {
  editorStore,
  edit,
  select,
  useLiveProject,
  useSelection,
} from './editor-store'
import { redoWithNotice, undoWithNotice } from './history-notice'
import { attachTimeline, playhead, scrubbed } from './playback'
import { fromTimelineSelection, toTimelineSelection } from './selection'
import { closeSource } from './source-monitor'
import { applyTimelineOp, type TimelineOp } from './timeline/ops'
import type { TimelineSelection } from './timeline/scene'
import { Timeline } from './timeline/timeline'
import { openPanel } from './tools/tool-store'
import { TrackHeaders } from './track-headers'
import { TRANSITION_TOOL_ID } from './transitions/tools'

const commitOp = (op: TimelineOp) =>
  edit((project) => applyTimelineOp(project, op))

const selectOnTimeline = (selection: TimelineSelection) => {
  if (selection) closeSource()
  select(fromTimelineSelection(selection))
  if (selection?.lane === 'transition') openPanel(TRANSITION_TOOL_ID)
}

const dropAsset = (timeUs: number, assetId: string) =>
  edit((project) => addFromBin(project, assetId, crypto.randomUUID(), timeUs))

export function EditorTimeline() {
  const project = useLiveProject()
  const selection = toTimelineSelection(project, useSelection())
  const agentTouchedIds = useSelector(
    editorStore,
    (state) => state.agentTouchedIds
  )
  const touchedIds = useMemo(
    () => agentTouchedIds.map((id) => timelineTextId(project.texts, id)),
    [agentTouchedIds, project.texts]
  )
  return (
    <section
      aria-label={strings.web.timeline}
      className='flex h-full flex-col bg-card'
    >
      <MediaBin />
      <div className='min-h-0 flex-1'>
        <Timeline
          project={project}
          selection={selection}
          agentTouchedIds={touchedIds}
          playhead={playhead}
          media={editorMedia}
          initialView={initialView()}
          headers={<TrackHeaders project={project} />}
          onAttach={attachTimeline}
          onSeek={scrubbed}
          onSelect={selectOnTimeline}
          onCommit={commitOp}
          onUndo={undoWithNotice}
          onRedo={redoWithNotice}
          onGesture={holdSaves}
          onView={rememberView}
          onDropAsset={dropAsset}
        />
      </div>
    </section>
  )
}
