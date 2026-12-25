import { buildMotionScene, type MotionInput } from './motion-scenes.ts'
import type { Project } from './project.ts'
import { setTextPlacementAt } from './text-placement.ts'
import { addText, setTextAnimation, trimText } from './text.ts'
import { projectEndUs } from './timeline.ts'

export function addMotionTitles(
  project: Project,
  input: MotionInput,
  newId: () => string
): Project {
  if (input.preset === 'route' || input.preset === 'waveform') return project
  const end = projectEndUs(project)
  if (end < 500_000) return project
  const startUs = Math.max(
    0,
    Math.min(Math.round(input.startUs), end - 500_000)
  )
  const scene = buildMotionScene({
    ...input,
    startUs,
    durationUs: Math.min(input.durationUs, end - startUs),
  })
  return scene.texts.reduce((current, layer) => {
    const id = newId()
    const withText = setTextPlacementAt(
      addText(current, id, startUs, layer.text, layer),
      id,
      startUs,
      { x: layer.x, y: layer.y, size: layer.size }
    )
    const added = withText.texts.find((t) => t.id === id)
    if (!added) return current
    return setTextAnimation(
      setTextAnimation(
        trimText(withText, id, 'end', startUs + scene.durationUs - added.endUs),
        id,
        'in',
        layer.animIn
      ),
      id,
      'out',
      layer.animOut
    )
  }, project)
}
