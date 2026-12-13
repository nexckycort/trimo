import { commit, createHistory, redo, undo } from '@trimo/core'
import { useState } from 'react'
import { currentPalette } from '@/theme/current-palette'
import { demoProject } from './demo-project'
import { createStubMedia } from './media'
import { applyTimelineOp, type TimelineOp } from './ops'
import { createPlayheadCell } from './playhead'
import type { TimelineSelection } from './scene'
import { Timeline } from './timeline'

const media = createStubMedia(currentPalette)

const ignoreSeek = () => {}

export default function TimelineDemo() {
  const [history, setHistory] = useState(() => createHistory(demoProject()))
  const [selection, setSelection] = useState<TimelineSelection>(null)
  const [playhead] = useState(createPlayheadCell)
  const applyOp = (op: TimelineOp) =>
    setHistory((current) =>
      commit(current, applyTimelineOp(current.present, op))
    )
  return (
    <Timeline
      project={history.present}
      selection={selection}
      agentTouchedIds={[]}
      playhead={playhead}
      media={media}
      onSeek={ignoreSeek}
      onSelect={setSelection}
      onCommit={applyOp}
      onUndo={() => setHistory(undo)}
      onRedo={() => setHistory(redo)}
    />
  )
}
