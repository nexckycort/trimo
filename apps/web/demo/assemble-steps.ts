import {
  laneLayout,
  layoutClips,
  overlayEndUs,
  type Project,
  projectEndUs,
} from '@trimo/core'
import type { Locator, Page } from 'playwright'
import type { e2eHandle } from '../src/e2e-handle'
import { LANES } from '../src/editor/timeline/metrics'
import type { Plan, PlanPlacement, PlanText } from './assemble-plan'

declare global {
  interface Window {
    trimo: typeof e2eHandle
  }
}

const SIZES = [
  { label: 'Pequeño', value: 0.045 },
  { label: 'Mediano', value: 0.06 },
  { label: 'Grande', value: 0.09 },
]
const hold = (ms: number) => Bun.sleep(ms)
const exact = (name: string) => ({ name, exact: true })
const us = (seconds: number) => Math.round(seconds * 1e6)

export const assembleSteps = (
  page: Page,
  shot: (name: string) => Promise<void>
) => {
  const tools = page.getByRole('region', exact('Herramientas'))
  const inspector = page.getByRole('complementary', exact('Inspector'))
  const timeline = page.locator('canvas[aria-label="Línea de tiempo"]')
  const tool = (name: string) => tools.getByRole('button', exact(name))
  const radio = (name: string) => inspector.getByRole('radio', exact(name))
  const pointer = { x: 960, y: 400 }

  const project = () =>
    page.evaluate(() => window.trimo.editorStore.state.history.present)
  const until = async (check: (current: Project) => boolean, what: string) => {
    const deadline = Date.now() + 30_000
    while (!check(await project())) {
      if (Date.now() > deadline) throw new Error(`Trimo did not ${what}`)
      await hold(50)
    }
  }
  const glide = async (x: number, y: number, ms = 160) => {
    const steps = Math.max(4, Math.round(ms / 16))
    const from = { ...pointer }
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      await page.mouse.move(
        from.x + (x - from.x) * eased,
        from.y + (y - from.y) * eased
      )
      await hold(ms / steps)
    }
    pointer.x = x
    pointer.y = y
  }
  const tap = async (x: number, y: number) => {
    await glide(x, y)
    await hold(120)
    await page.mouse.down()
    await hold(50)
    await page.mouse.up()
    await hold(120)
  }
  const drag = async (
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    ms = 450
  ) => {
    await glide(fromX, fromY)
    await hold(200)
    await page.mouse.move(fromX, fromY)
    await hold(100)
    await page.mouse.down()
    await hold(100)
    await glide(fromX + Math.sign(toX - fromX) * 6, fromY, 60)
    await glide(toX, toY, ms)
    await hold(120)
    await page.mouse.up()
    await hold(150)
  }
  const press = async (target: Locator) => {
    const rect = await target.boundingBox()
    if (!rect) throw new Error('Control is not visible')
    await tap(rect.x + rect.width / 2, rect.y + rect.height / 2)
  }
  const root = async () => {
    for (
      let level = 0;
      level < 5 && !(await tool('Texto').isVisible());
      level += 1
    ) {
      if (await tool('Atrás').isVisible()) await press(tool('Atrás'))
      else await page.keyboard.press('Escape')
      await hold(120)
    }
  }
  const open = async (name: string) => {
    for (
      let level = 0;
      level < 4 && !(await tool(name).isVisible());
      level += 1
    ) {
      await press(tool('Atrás'))
      await hold(120)
    }
    await press(tool(name))
    await hold(150)
  }
  const seek = async (seconds: number) => {
    await page.evaluate((at) => window.trimo.movePlayhead(at), us(seconds))
    await page.waitForFunction(
      (at) => Math.abs(window.trimo.playheadUs() - at) < 20_000,
      us(seconds),
      { polling: 30 }
    )
  }
  const fit = async () => {
    await timeline.focus()
    await page.keyboard.press('Shift+Z')
    await hold(250)
    const box = await timeline.boundingBox()
    if (!box) throw new Error('Timeline canvas is missing')
    const current = await project()
    const perSecond = (box.width * 0.92 * 1e6) / projectEndUs(current)
    return {
      box,
      current,
      x: (seconds: number) => box.x + 12 + seconds * perSecond,
    }
  }
  const choose = async (trigger: () => Promise<void>, files: string[]) => {
    const picker = page.waitForEvent('filechooser')
    await trigger()
    await (await picker).setFiles(files)
  }

  const importClips = async (plan: Plan) => {
    await page.getByRole('button', exact('Nuevo proyecto')).click()
    await page.waitForURL(/\/editor\//)
    await hold(800)
    await choose(
      () => press(page.getByRole('button', exact('Agregar medios'))),
      plan.clips.map((clip) => clip.file)
    )
    await page.waitForFunction(
      (size) =>
        Object.keys(window.trimo.mediaStore.state.proxies).length === size,
      plan.clips.length,
      { timeout: 600_000, polling: 500 }
    )
    await until(
      (current) => current.clips.length === plan.clips.length,
      'import every clip'
    )
    await shot('imported')
  }

  const canvas = async (plan: Plan) => {
    await root()
    await open('Lienzo')
    await press(radio(plan.ratio))
    await press(radio(plan.background))
    await hold(300)
    await shot('canvas')
    await root()
  }

  const selectClipAt = async (seconds: number, id: string) => {
    await root()
    await seek(seconds)
    await press(tool('Editar'))
    await page.waitForFunction(
      (clipId) =>
        window.trimo.currentSelection(window.trimo.editorStore.state)?.id ===
        clipId,
      id,
      { polling: 50 }
    )
  }

  const trimOnBeat = async (plan: Plan) => {
    const count = plan.clips.length
    for (const [index] of plan.clips.entries()) {
      const end = plan.clips
        .slice(0, index + 1)
        .reduce((sum, clip) => sum + clip.keep, 0)
      await seek(end)
      await timeline.focus()
      await page.keyboard.press('s')
      await until(
        (current) => current.clips.length === count + 1,
        `split clip ${index + 1}`
      )
      const tail = placedClip(await project(), index + 1)
      await selectClipAt((tail.startUs + tail.endUs) / 2e6, tail.id)
      if (await tool('Eliminar').isVisible()) await press(tool('Eliminar'))
      else await page.keyboard.press('Delete')
      await until(
        (current) => current.clips.length === count,
        `delete the tail of clip ${index + 1}`
      )
    }
    await shot('trimmed')
  }

  const transitions = async (plan: Plan) => {
    for (const transition of plan.transitions) {
      const clip = placedClip(await project(), transition.clip)
      await selectClipAt((clip.startUs + clip.endUs) / 2e6, clip.id)
      await open('Transición')
      await press(radio(transition.kind))
      await until(
        (current) => Boolean(current.clips[transition.clip]?.transition),
        `add a transition after clip ${transition.clip + 1}`
      )
    }
    await root()
    await shot('transitions')
  }

  const music = async (plan: Plan) => {
    await root()
    await seek(0)
    await open('Audio')
    await choose(() => press(tool('Música')), [plan.music])
    await until((current) => current.audioClips.length === 1, 'add the music')
    await root()
    await shot('music')
  }

  const frame = async () => {
    const rect = await page.getByTestId('text-safe-area').evaluate((node) => {
      const parent = node.parentElement!.getBoundingClientRect()
      return {
        x: parent.x,
        y: parent.y,
        width: parent.width,
        height: parent.height,
      }
    })
    return rect
  }
  const selection = async () => {
    const box = page.getByTestId('transform-box')
    await box.waitFor({ state: 'visible' })
    const rect = await box.boundingBox()
    if (!rect) throw new Error('Nothing is selected in the preview')
    return rect
  }
  const place = async (at: PlanPlacement, scale?: number) => {
    const area = await frame()
    if (at.width || scale) {
      const rect = await selection()
      const k = scale ?? ((at.width ?? 0) * area.width) / rect.width
      const cx = rect.x + rect.width / 2
      const cy = rect.y + rect.height / 2
      const corner = { x: rect.x + rect.width, y: rect.y + rect.height }
      await drag(
        corner.x - 1,
        corner.y - 1,
        cx + (corner.x - cx) * k - 1,
        cy + (corner.y - cy) * k - 1,
        500
      )
    }
    const rect = await selection()
    const targetX =
      area.x + at.x * area.width + (at.anchor === 'left' ? rect.width / 2 : 0)
    const targetY = area.y + at.y * area.height
    const cx = rect.x + rect.width / 2
    const cy = rect.y + rect.height / 2
    await drag(cx, cy, targetX, targetY, 450)
  }
  const hoverEdge = async (x: number, y: number) => {
    await glide(x, y)
    for (const dx of [0, 1, 2, -1, 3, -2, 4, -3, 5, -4, 6, -5, 8, -7, 10, -9]) {
      await page.mouse.move(x + dx, y)
      await hold(80)
      if (
        (await timeline.evaluate((node) => node.style.cursor)) === 'ew-resize'
      ) {
        pointer.x = x + dx
        return x + dx
      }
    }
    throw new Error(`No trim handle near ${Math.round(x)}, ${Math.round(y)}`)
  }

  const trimEnd = async (
    lane: 'text' | 'overlay',
    index: number,
    end: number
  ) => {
    await seek(end)
    const view = await fit()
    const layout = laneLayout(view.current, LANES)
    const span = laneSpan(view.current, lane, index)
    const top =
      lane === 'text'
        ? layout.textTop +
          (layout.textRows[index] ?? 0) * (LANES.textHeight + LANES.rowGap) +
          LANES.textHeight / 2
        : LANES.overlayTop +
          (layout.overlayRows[index] ?? 0) *
            (LANES.overlayHeight + LANES.rowGap) +
          LANES.overlayHeight / 2
    if (Math.abs(span.endUs - us(end)) < 1000) return
    const y = view.box.y + top
    const edge = await hoverEdge(view.x(span.endUs / 1e6) - 3, y)
    await drag(edge, y, view.x(end), y, 500)
    const ends = (current: Project) => laneSpan(current, lane, index).endUs
    await until(
      (current) => Math.abs(ends(current) - us(end)) < 1000,
      `move the ${lane} ${index + 1} end to ${end}s`
    )
  }

  const overlays = async (plan: Plan) => {
    for (const [index, overlay] of plan.overlays.entries()) {
      await root()
      await seek(overlay.start)
      await choose(() => open('Superposición'), [overlay.file])
      await until(
        (current) => current.overlays.length === index + 1,
        'add the overlay'
      )
      await seek(overlay.start + 0.4)
      await place(overlay.at)
      await trimEnd('overlay', index, overlay.end)
    }
    await root()
    await shot('overlays')
  }

  const addText = async (text: PlanText, index: number) => {
    await root()
    await seek(text.start)
    await open('Texto')
    await press(tool('Agregar texto'))
    const field = inspector.getByRole('textbox', exact('Texto'))
    await field.fill(text.text)
    await field.press('Control+Enter')
    await until(
      (current) => current.texts[index]?.text === text.text,
      `write "${text.text}"`
    )
    await open('Plantillas')
    await press(radio(text.template))
    await open('Estilo')
    const preset = SIZES.reduce((best, option) =>
      Math.abs(option.value - text.size) < Math.abs(best.value - text.size)
        ? option
        : best
    )
    await press(radio(preset.label))
    if (text.align === 'left') await press(radio('Alinear a la izquierda'))
    if (text.color)
      await press(
        inspector
          .getByRole('radiogroup', exact('Color'))
          .getByRole('radio', exact(text.color))
      )
    if (text.animIn || text.animOut) {
      await open('Animación')
      if (text.animIn)
        await press(
          inspector
            .getByRole('radiogroup', exact('Animación: Entrada'))
            .getByRole('radio', exact(text.animIn))
        )
      if (text.animOut)
        await press(
          inspector
            .getByRole('radiogroup', exact('Animación: Salida'))
            .getByRole('radio', exact(text.animOut))
        )
    }
    await seek(Math.min(text.end - 0.05, text.start + 0.7))
    await place(
      text.at,
      Math.abs(text.size / preset.value - 1) > 0.02
        ? text.size / preset.value
        : undefined
    )
    await trimEnd('text', index, text.end)
  }

  const texts = async (plan: Plan) => {
    for (const [index, text] of plan.texts.entries()) await addText(text, index)
    await root()
    await shot('texts')
  }

  return {
    importClips,
    canvas,
    trimOnBeat,
    transitions,
    music,
    overlays,
    texts,
    project,
    press,
    seek,
    root,
  }
}

const laneSpan = (
  project: Project,
  lane: 'text' | 'overlay',
  index: number
) => {
  if (lane === 'text') {
    const text = project.texts[index]
    if (!text) throw new Error(`Missing text ${index + 1}`)
    return { startUs: text.startUs, endUs: text.endUs }
  }
  const overlay = project.overlays[index]
  if (!overlay) throw new Error(`Missing overlay ${index + 1}`)
  return { startUs: overlay.startUs, endUs: overlayEndUs(overlay) }
}

const placedClip = (project: Project, index: number) => {
  const clip = layoutClips(project.clips)[index]
  if (!clip) throw new Error(`Missing clip ${index + 1}`)
  return clip
}
