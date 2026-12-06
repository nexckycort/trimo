import { useSelector } from '@tanstack/react-store'
import { currentSelection, editorStore, liveProject } from '../editor-store'
import { type KeyframeSubject, keyframeSubjectOf } from './subject'

export const useKeyframeSubject = () =>
  useSelector(
    editorStore,
    (state) =>
      keyframeSubjectOf({
        project: liveProject(state),
        selection: currentSelection(state),
      }),
    { compare: sameSubject }
  )

const sameSubject = (a: KeyframeSubject | null, b: KeyframeSubject | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.target.kind === b.target.kind &&
    a.target.id === b.target.id &&
    a.item.startUs === b.item.startUs &&
    a.item.endUs === b.item.endUs &&
    a.item.keyframes === b.item.keyframes)
