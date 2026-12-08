import { strings } from '@/i18n/strings'
import { editorMedia } from './editor-media'
import { holdSaves, initialView, rememberView } from './editor-session'
import {
  edit,
  redoEdit,
  select,
  undoEdit,
  useLiveProject,
  useSelection,
} from './editor-store'
import { attachTimeline, playhead, scrubbed } from './playback'
import { fromTimelineSelection, toTimelineSelection } from './selection'
import { applyTimelineOp, type TimelineOp } from './timeline/ops'
import type { TimelineSelection } from './timeline/scene'
import { Timeline } from './timeline/timeline'
import { openPanel } from './tools/tool-store'
import { TrackHeaders } from './track-headers'
import { TRANSITION_TOOL_ID } from './transitions/tools'

const commitOp = (op: TimelineOp) =>
  edit((project) => applyTimelineOp(project, op))

const selectOnTimeline = (selection: TimelineSelection) => {
  select(fromTimelineSelection(selection))
  if (selection?.lane === 'transition') openPanel(TRANSITION_TOOL_ID)
}

export function EditorTimeline() {
  const project = useLiveProject()
  const selection = toTimelineSelection(useSelection())
  return (
    <section aria-label={strings.web.timeline} className='h-full bg-card'>
      <Timeline
        project={project}
        selection={selection}
        playhead={playhead}
        media={editorMedia}
        initialView={initialView()}
        headers={
          <TrackHeaders mainTrackMuted={project.mainTrackMuted ?? false} />
        }
        onAttach={attachTimeline}
        onSeek={scrubbed}
        onSelect={selectOnTimeline}
        onCommit={commitOp}
        onUndo={undoEdit}
        onRedo={redoEdit}
        onGesture={holdSaves}
        onView={rememberView}
      />
    </section>
  )
}
