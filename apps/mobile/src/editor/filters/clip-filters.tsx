import { setClipFilter, setFilterForAllClips } from '@trimo/core'
import { StyleSheet, View } from 'react-native'
import { useEditor } from '../editor-store'
import { FilterPanel } from './filter-panel'

export function ClipFilters({
  clipId,
  onDone,
}: {
  clipId: string
  onDone: () => void
}) {
  const clip = useEditor((state) =>
    state.history.present.clips.find((candidate) => candidate.id === clipId)
  )
  const edit = useEditor((state) => state.edit)
  if (!clip) return null
  return (
    <View style={StyleSheet.absoluteFill}>
      <FilterPanel
        value={clip.filter}
        onChange={(filter) =>
          edit((project) => setClipFilter(project, clipId, filter))
        }
        onApplyToAll={() =>
          edit((project) => setFilterForAllClips(project, clip.filter))
        }
        onDone={onDone}
      />
    </View>
  )
}
