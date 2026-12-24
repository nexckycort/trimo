import { type TextOverlay, textAnimationWindows, textLoopOf } from '@trimo/core'
import { useEditor } from '../editor-store'
import { useTool } from '../tools/tool-context'

export type AnimationTab = 'in' | 'out' | 'loop'

const LEAD_US = 300_000
const LOOP_US = 2_000_000

const kindOf = (text: TextOverlay, tab: AnimationTab) => {
  if (tab === 'loop') return textLoopOf(text).kind
  return tab === 'in' ? text.animIn.kind : text.animOut.kind
}

const rangeOf = (text: TextOverlay, tab: AnimationTab) => {
  const windows = textAnimationWindows(text)
  const settledUs = text.startUs + windows.inUs
  const leavingUs = text.endUs - windows.outUs
  if (tab === 'in')
    return {
      fromUs: text.startUs,
      toUs: Math.min(text.endUs, settledUs + LEAD_US),
    }
  if (tab === 'out')
    return {
      fromUs: Math.max(text.startUs, leavingUs - LEAD_US),
      toUs: text.endUs,
    }
  return {
    fromUs: settledUs,
    toUs: Math.min(Math.max(settledUs, leavingUs), settledUs + LOOP_US),
  }
}

export const usePreviewAnimation = (textId: string) => {
  const { playRange } = useTool()

  return (tab: AnimationTab) => {
    const text = useEditor
      .getState()
      .history.present.texts.find((candidate) => candidate.id === textId)
    if (!text || kindOf(text, tab) === 'none') return
    const range = rangeOf(text, tab)
    void playRange(tab === 'out' ? { ...range, restUs: range.fromUs } : range)
  }
}
