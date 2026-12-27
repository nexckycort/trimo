import { expect } from 'bun:test'
import { DEFAULT_CHROMA } from '@trimo/core'
import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  history,
  media,
  movePlayhead,
  openEditor,
  toolsHome,
  project,
} from './support/app'

type Point = { x: number; y: number }

const drag = async (page: Page, from: Point, to: Point) => {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await page.mouse.up()
}

flow('overlay, look, transform and canvas tools', async (page) => {
  await openEditor(page)
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })

  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
  )
  await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')

  await choose(
    page,
    () => tools.getByRole('button', { name: 'Overlay', exact: true }).click(),
    `${media}/trimo-e2e-logo.png`
  )
  await expectProject(page, (p) => p.overlays.length === 1, 'added an overlay')

  await tools.getByRole('button', { name: 'Opacity' }).click()
  await inspector.getByRole('slider', { name: 'Opacity' }).press('Home')
  await expectProject(
    page,
    (p) => p.overlays[0]?.transform.opacity === 0,
    'Opacity commits through the keyboard'
  )
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.overlays[0]?.transform.opacity === 1,
    'undo restores the opacity'
  )

  await page.keyboard.press('a')
  await inspector.getByRole('slider', { name: 'Brightness' }).press('End')
  await expectProject(
    page,
    (p) => p.overlays[0]?.adjust?.brightness === 1,
    'Adjust sets the overlay brightness'
  )
  const brightness = await inspector
    .getByRole('slider', { name: 'Brightness' })
    .boundingBox()
  if (!brightness) throw new Error('no Brightness thumb')
  const beforeNudge = await history(page)
  await page.mouse.click(
    brightness.x - 40,
    brightness.y + brightness.height / 2
  )
  await expectProject(
    page,
    (p) => p.overlays[0]?.adjust?.brightness === 0.99,
    'a click left of the thumb steps one point down'
  )
  expect(await history(page)).toEqual({
    ...beforeNudge,
    steps: beforeNudge.steps + 1,
  })

  await page.keyboard.press('c')
  await inspector.getByRole('radio', { name: 'Screen green' }).click()
  await expectProject(
    page,
    (p) =>
      (p.overlays[0]?.chroma?.color ?? DEFAULT_CHROMA.color) !==
      DEFAULT_CHROMA.color,
    'Chroma key picks the key color'
  )

  await page.keyboard.press('m')
  await inspector.getByRole('radio', { name: 'Heart' }).click()
  await inspector.getByRole('switch', { name: 'Invert' }).check()
  await expectProject(
    page,
    (p) => p.overlays[0]?.mask?.shape === 'heart' && p.overlays[0].mask.invert,
    'Mask shape and invert'
  )

  await tools.getByRole('button', { name: 'Blend' }).click()
  await inspector.getByRole('radio', { name: 'Screen' }).click()
  await expectProject(
    page,
    (p) => p.overlays[0]?.blend === 'screen',
    'Blend mode'
  )

  await toolsHome(page)
  await page.keyboard.press('e')
  await page.keyboard.press('t')
  await inspector.getByRole('radio', { name: 'Wipe' }).click()
  await expectProject(
    page,
    (p) => p.clips[0]?.transition?.kind === 'wipe',
    'Transition between the clips'
  )

  await toolsHome(page)
  await tools.getByRole('button', { name: 'Filters' }).click()
  await tools.getByRole('button', { name: 'Clip filter' }).click()
  await inspector.getByRole('radio', { name: 'Classic' }).click()
  await inspector.getByRole('radio', { name: 'Sepia' }).click()
  await inspector
    .getByRole('slider', { name: 'Filter intensity' })
    .press('Home')
  await expectProject(
    page,
    (p) => p.clips[0]?.filter === 'sepia' && p.clips[0].filterIntensity === 0,
    'Clip filter and intensity'
  )
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => (p.clips[0]?.filter ?? null) === null,
    'undo removes the filter'
  )

  await inspector.getByRole('radio', { name: 'Adjust', exact: true }).click()
  await inspector.getByRole('radio', { name: 'Exposure' }).click()
  await inspector.getByRole('slider', { name: 'Exposure' }).press('End')
  await inspector.getByRole('button', { name: 'Copy adjustments' }).click()
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => (p.clips[0]?.adjust?.exposure ?? 0) === 0,
    'undo removes the exposure before pasting'
  )
  await inspector.getByRole('button', { name: 'Paste adjustments' }).click()
  await expectProject(
    page,
    (p) => p.clips[0]?.adjust?.exposure === 1,
    'Paste adjustments brings the copied exposure back'
  )
  await inspector.getByRole('button', { name: 'Apply to all' }).click()
  await expectProject(
    page,
    (p) => p.clips.every((clip) => clip.adjust?.exposure === 1),
    'Adjust applies the exposure to every clip'
  )
  await inspector.getByRole('radio', { name: 'Presets' }).click()
  await inspector.getByRole('button', { name: 'Save as preset' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => (p.clips[0]?.adjust?.exposure ?? 0) === 0,
    'undo removes the exposure'
  )
  await inspector.getByRole('button', { name: 'Preset 1', exact: true }).click()
  await expectProject(
    page,
    (p) => p.clips[0]?.adjust?.exposure === 1,
    'a saved preset applies its look'
  )
  await page.keyboard.press('Control+z')
  await inspector.getByRole('button', { name: 'Add from a link' }).click()
  await page
    .getByRole('dialog')
    .getByRole('textbox', { name: 'Filter link' })
    .fill(
      'https://trimo.evuo.cc/f/#eyJ2IjoxLCJuIjoiU2hhcmVkIGxvb2siLCJmIjoibW9ubyIsImkiOjEsImEiOnsiZXhwb3N1cmUiOjAuM319'
    )
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Add to presets' })
    .click()
  await inspector
    .getByRole('button', { name: 'Shared look', exact: true })
    .waitFor()

  await toolsHome(page)
  await page.keyboard.press('e')
  await page.keyboard.press('Shift+E')
  await inspector.getByRole('radio', { name: 'VHS' }).click()
  await inspector.getByRole('slider', { name: 'Effect intensity' }).press('End')
  await expectProject(
    page,
    (p) =>
      p.clips[0]?.effect?.kind === 'vhs' && p.clips[0].effect.intensity === 1,
    'Clip effect and intensity'
  )
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => (p.clips[0]?.effect ?? null) === null,
    'undo removes the effect'
  )

  await toolsHome(page)
  await movePlayhead(page, 200_000)
  await page.keyboard.press('e')
  await page.keyboard.press('Shift+T')
  await inspector.getByRole('button', { name: 'Flip H' }).click()
  await inspector.getByRole('slider', { name: 'Scale' }).press('End')
  await expectProject(
    page,
    (p) => p.clips[0]?.flipX && p.clips[0].transform.scale === 4,
    'Transform flips and scales the clip'
  )

  await page.keyboard.press('p')
  await movePlayhead(page, 1_500_000)
  await page.keyboard.press('p')
  await expectProject(
    page,
    (p) => p.clips[0]?.keyframes.length === 2,
    'P adds keyframes at the playhead'
  )
  await inspector.getByRole('slider', { name: 'Position X' }).press('Home')
  await expectProject(
    page,
    (p) =>
      p.clips[0]?.keyframes[1]?.transform.x === 0 &&
      p.clips[0].keyframes[0]?.transform.x === 0.5,
    'Transform edits the keyframe under the playhead'
  )
  await movePlayhead(page, 200_000)
  await page.keyboard.press('Shift+P')
  await inspector.getByRole('radio', { name: 'Smooth' }).click()
  await expectProject(
    page,
    (p) => p.clips[0]?.keyframes[0]?.easing === 'easeInOut',
    'Curve sets the easing of the keyframe at the playhead'
  )

  await page.keyboard.press('c')
  await inspector.getByRole('radio', { name: '1:1' }).click()
  await expectProject(
    page,
    (p) => (p.clips[0]?.crop.top ?? 0) > 0.2,
    'Crop locks to a square'
  )

  await page.keyboard.press('Shift+A')
  await inspector.getByRole('radio', { name: 'Zoom in' }).click()
  await inspector.getByRole('radio', { name: 'Out', exact: true }).click()
  await inspector.getByRole('radio', { name: 'Spin' }).click()
  await expectProject(
    page,
    (p) =>
      p.clips[0]?.animIn?.kind === 'zoomIn' &&
      p.clips[0].animOut?.kind === 'spin',
    'Clip animation in and out'
  )

  await toolsHome(page)
  await tools.getByRole('button', { name: 'Canvas' }).click()
  await inspector.getByRole('radio', { name: '9:16' }).click()
  await inspector.getByRole('radio', { name: 'Blur', exact: true }).click()
  await inspector.getByRole('slider', { name: 'Blur strength' }).press('End')
  await expectProject(
    page,
    (p) =>
      p.canvas.width * 16 === p.canvas.height * 9 &&
      p.background.kind === 'blur' &&
      p.background.amount === 1,
    'Canvas ratio and blurred background'
  )
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.background.kind === 'blur' && p.background.amount === 0.5,
    'undo restores the blur strength'
  )

  await page.keyboard.press('Escape')
  await movePlayhead(page, 500_000)
  const preview = page.getByRole('application', { name: /^Preview/ })
  const area = (await preview.boundingBox())!
  const canvas = (await project(page)).canvas
  const scale = Math.min(area.width / canvas.width, area.height / canvas.height)
  const frame = {
    x: area.x + (area.width - canvas.width * scale) / 2,
    y: area.y + (area.height - canvas.height * scale) / 2,
    width: canvas.width * scale,
    height: canvas.height * scale,
  }
  const center = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 }
  const steps = (await history(page)).steps
  await drag(page, center, { x: center.x + 5, y: center.y + 100 })
  await expectProject(
    page,
    (p) =>
      Math.abs((p.overlays[0]?.transform.x ?? 0) - 0.5) < 0.01 &&
      (p.overlays[0]?.transform.y ?? 0) > 0.55,
    'dragging the overlay moves it and snaps to the vertical center'
  )
  expect((await history(page)).steps).toBe(steps + 1)

  const box = (await page.getByTestId('transform-box').boundingBox())!
  const corner = { x: box.x + box.width, y: box.y + box.height }
  await drag(page, corner, { x: corner.x + 60, y: corner.y + 60 })
  await expectProject(
    page,
    (p) => (p.overlays[0]?.transform.scale ?? 0) > 0.6,
    'dragging the corner resizes the overlay'
  )

  await page.keyboard.press('p')
  await movePlayhead(page, 2_000_000)
  const moved = (await page.getByTestId('transform-box').boundingBox())!
  const middle = { x: moved.x + moved.width / 2, y: moved.y + moved.height / 2 }
  await drag(page, middle, { x: middle.x - 80, y: middle.y })
  await expectProject(
    page,
    (p) =>
      p.overlays[0]?.keyframes.length === 2 &&
      (p.overlays[0].keyframes[1]?.transform.x ?? 1) <
        (p.overlays[0].keyframes[0]?.transform.x ?? 0),
    'a drag after a keyframe adds a keyframe at the playhead'
  )
  await page.keyboard.press('ArrowUp')
  await expectProject(
    page,
    (p) =>
      (p.overlays[0]?.keyframes[1]?.transform.y ?? 1) <
      (p.overlays[0]?.keyframes[0]?.transform.y ?? 0),
    'arrow keys nudge the selected overlay'
  )
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.overlays[0]?.keyframes.length === 1,
    'undo removes the dragged keyframe'
  )
  await page.mouse.click(frame.x + 4, frame.y + 4)
  expect(
    await page.evaluate(
      () => window.trimo.currentSelection(window.trimo.editorStore.state)?.scope
    )
  ).toBe('clip')
  console.log('ok: clicking the video on the preview selects its clip')
})
