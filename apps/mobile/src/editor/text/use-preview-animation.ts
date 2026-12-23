import { type TextOverlay, textAnimationWindows, textLoopOf } from '@trimo/core'
import { useEffect, useRef } from 'react'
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
  const { play, pause, playheadUs } = useTool()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  return async (tab: AnimationTab) => {
    const text = useEditor
      .getState()
      .history.present.texts.find((candidate) => candidate.id === textId)
    if (!text || kindOf(text, tab) === 'none') return
    const { fromUs, toUs } = rangeOf(text, tab)
    clearTimeout(timer.current)
    await pause()
    playheadUs.set(fromUs)
    await play()
    timer.current = setTimeout(
      () => {
        if (Math.abs(playheadUs.get() - toUs) < LEAD_US)
          void pause().then(() => {
            if (tab === 'out') playheadUs.set(fromUs)
          })
      },
      (toUs - fromUs) / 1000
    )
  }
}
