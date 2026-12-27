import {
  animationPreviewRange,
  type TextOverlay,
  textAnimationWindows,
  textLoopOf,
} from '@trimo/core'
import { useEditor } from '../editor-store'
import { useTool } from '../tools/tool-context'

export type AnimationTab = 'in' | 'out' | 'loop'

const LOOP_US = 2_000_000

const kindOf = (text: TextOverlay, tab: AnimationTab) => {
  if (tab === 'loop') return textLoopOf(text).kind
  return tab === 'in' ? text.animIn.kind : text.animOut.kind
}

export const usePreviewAnimation = (textId: string) => {
  const { playRange } = useTool()

  return (tab: AnimationTab) => {
    const text = useEditor
      .getState()
      .history.present.texts.find((candidate) => candidate.id === textId)
    if (!text || kindOf(text, tab) === 'none') return
    const range = animationPreviewRange(
      text,
      textAnimationWindows(text),
      tab,
      LOOP_US
    )
    void playRange(tab === 'out' ? { ...range, restUs: range.fromUs } : range)
  }
}
