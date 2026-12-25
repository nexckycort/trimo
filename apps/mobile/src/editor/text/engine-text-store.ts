import type { TextOverlay } from '@trimo/core'
import { useEffect } from 'react'
import { create } from 'zustand'
import { useEditor } from '../editor-store'
import { isAnimatedText } from '../timeline/text-animation'
import { useBlockMembers } from './use-block-members'

type EngineTextState = { animating: boolean; held: boolean }

const useEngineText = create<EngineTextState>()(() => ({
  animating: false,
  held: false,
}))

export const useShowAnimatedText = () =>
  useEffect(() => {
    useEngineText.setState({ animating: true })
    return () => useEngineText.setState({ animating: false })
  }, [])

export const holdText = (held: boolean) => useEngineText.setState({ held })

export const useEngineDraws = (
  texts: readonly TextOverlay[],
  isPlaying: boolean
) => {
  const moving = useEngineText(
    (state) => (isPlaying || state.animating) && !state.held
  )
  return moving && texts.some(isAnimatedText)
}

export const useHiddenTextIds = (isPlaying: boolean): readonly string[] => {
  const selected = useBlockMembers(useEditor((state) => state.selectedTextId))
  return useEngineDraws(selected, isPlaying)
    ? []
    : selected.map((text) => text.id)
}
