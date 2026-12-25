import type { TextOverlay } from '@trimo/core'
import { useEffect } from 'react'
import { create } from 'zustand'
import { useEditor } from '../editor-store'
import { isAnimatedText } from '../timeline/text-animation'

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
  text: TextOverlay | undefined,
  isPlaying: boolean
) => {
  const moving = useEngineText(
    (state) => (isPlaying || state.animating) && !state.held
  )
  return moving && text !== undefined && isAnimatedText(text)
}

export const useHiddenTextIds = (isPlaying: boolean): readonly string[] => {
  const selected = useEditor((state) =>
    state.history.present.texts.find((text) => text.id === state.selectedTextId)
  )
  return useEngineDraws(selected, isPlaying) || !selected ? [] : [selected.id]
}
