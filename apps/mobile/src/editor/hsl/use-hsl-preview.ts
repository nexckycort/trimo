import { applyHslLut, type HslRecipe, type Lut } from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import { strings } from '@/i18n/strings'
import { cancelPreview, previewEdit } from '../editor-store'
import { bakeHslCube, hslLutName } from './hsl-bake'
import { deleteHslLut, writeHslLut } from './hsl-files'

const DEBOUNCE_MS = 140
const KEPT_FILES = 2

type Baked = { recipe: HslRecipe; lut: Lut | null }

export const useHslPreview = (
  clipId: string,
  recipe: HslRecipe | null,
  before: boolean,
  supersededLutId: string | null
) => {
  const [baked, setBaked] = useState<Baked | null>(null)
  const unapplied = useRef<Lut[]>([])
  if (!recipe && baked) setBaked(null)

  useEffect(() => {
    if (!recipe) {
      unapplied.current.splice(0).forEach(deleteHslLut)
      return undefined
    }
    let stale = false
    const bake = async () => {
      const text = await bakeHslCube(recipe, () => stale)
      if (text === null) return
      const lut = await writeHslLut(text, hslLutName(recipe, strings.hsl.bands))
      if (stale) return deleteHslLut(lut)
      unapplied.current.push(lut)
      unapplied.current
        .splice(0, unapplied.current.length - KEPT_FILES)
        .forEach(deleteHslLut)
      setBaked({ recipe, lut })
    }
    const timer = setTimeout(() => {
      bake().catch(() => {
        if (!stale) setBaked({ recipe, lut: null })
      })
    }, DEBOUNCE_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [recipe])

  useEffect(
    () => () => {
      unapplied.current.splice(0).forEach(deleteHslLut)
    },
    []
  )

  const shown = recipe ? (baked?.lut ?? null) : null
  useEffect(() => {
    if (!shown || before) return undefined
    previewEdit((project) =>
      applyHslLut(project, clipId, shown, supersededLutId)
    )
    return cancelPreview
  }, [shown, before, clipId, supersededLutId])

  const ready = recipe && baked?.recipe === recipe ? baked : null
  return {
    lut: ready?.lut ?? null,
    failed: ready !== null && ready.lut === null,
    keep: (lut: Lut) => {
      unapplied.current = unapplied.current.filter(({ id }) => id !== lut.id)
    },
  }
}
