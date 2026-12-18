import {
  applyHslLut,
  type Clip,
  HSL_BANDS,
  hslBandChanged,
  type HslRecipe,
  readHslRecipe,
  STORED_LUT_SIZE,
} from '@trimo/core'
import { useEffect, useState } from 'react'
import { strings } from '@/i18n/strings'
import { LUTS_DIR } from '@/projects/project-storage'
import {
  readFile,
  removeFile,
  requestPersistence,
  writeFile,
} from '@/storage/opfs'
import { currentSelection, edit, editorStore } from '../editor-store'
import { toolStore } from '../tools/tool-store'
import { type ColorPreview, colorPreview } from './hsl-preview'

export const readColor = async (uri: string) => {
  if (!/^luts\/[^/]+\.cube$/.test(uri)) return null
  const file = await readFile(uri)
  return file ? readHslRecipe(await file.slice(0, 512).text()) : null
}

type Grade = { recipe: HslRecipe; preview: ColorPreview | null }

let worker: Worker | undefined
let requestId = 0

export const useColor = (
  clip: Clip,
  recipe: HslRecipe | null,
  before: boolean,
  supersededLutId: string | null
) => {
  const [result, setResult] = useState<Grade | null>(null)
  useEffect(() => {
    if (!recipe) return undefined
    const request = ++requestId
    const receive = ({ data }: MessageEvent<{ id: number; file: Blob }>) => {
      if (data.id !== request) return
      const id = crypto.randomUUID()
      const colors = HSL_BANDS.filter((band) => hslBandChanged(recipe[band.id]))
      const name = colors.map((band) => strings.hsl.bands[band.id]).join(' + ')
      const lut = {
        id,
        uri: `${LUTS_DIR}/${id}.cube`,
        name: `HSL · ${name}`.slice(0, 40),
        size: STORED_LUT_SIZE,
      }
      setResult({
        recipe,
        preview: { clip, lut, file: data.file, supersededLutId },
      })
    }
    const fail = () => {
      worker?.terminate()
      worker = undefined
      setResult({ recipe, preview: null })
    }
    const timer = window.setTimeout(() => {
      worker ??= new Worker(new URL('./hsl.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.addEventListener('message', receive)
      worker.addEventListener('error', fail)
      worker.postMessage({ id: request, recipe }, [])
    }, 140)
    return () => {
      window.clearTimeout(timer)
      worker?.removeEventListener('message', receive)
      worker?.removeEventListener('error', fail)
    }
  }, [clip, recipe, supersededLutId])
  const ready = recipe && result?.recipe === recipe ? result : null
  const preview = ready?.preview?.clip === clip ? ready.preview : null
  useEffect(() => {
    if (!preview || before) return undefined
    colorPreview.setState(() => preview)
    return () =>
      colorPreview.setState((current) => (current === preview ? null : current))
  }, [preview, before])
  return { preview, failed: ready?.preview === null }
}

export const saveColor = async (preview: ColorPreview) => {
  const { lut, clip, file } = preview
  const current = editorStore.state.history.present
  void requestPersistence().catch(() => false)
  await writeFile(lut.uri, file)
  const state = editorStore.state
  const selection = currentSelection(state)
  if (
    state.history.present !== current ||
    !current.clips.includes(clip) ||
    toolStore.state.panelId !== 'clip.hsl' ||
    selection?.scope !== 'clip' ||
    selection.id !== clip.id ||
    colorPreview.state !== preview
  ) {
    await removeFile(lut.uri)
    return false
  }
  edit((project) => applyHslLut(project, clip.id, lut, preview.supersededLutId))
  return true
}
