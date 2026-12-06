import { DEFAULT_CHROMA, type Project } from '@trimo/core'
import { chromium, type Page } from 'playwright'
import { createServer } from 'vite'

const root = `${import.meta.dir}/..`
const media = `${root}/../mobile-e2e/fixtures/media`

const server = await createServer({
  root,
  logLevel: 'warn',
  server: { port: 0, strictPort: false },
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })

const project = (page: Page) =>
  page.evaluate(async (): Promise<Project> => {
    const { editorStore } = await import('/src/editor/editor-store.ts')
    return editorStore.state.history.present
  })

const expectProject = async (
  page: Page,
  check: (current: Project) => boolean,
  what: string
) => {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    if (check(await project(page))) return console.log(`ok: ${what}`)
    await page.waitForTimeout(100)
  }
  throw new Error(`${what}: ${JSON.stringify(await project(page))}`)
}

const movePlayhead = (page: Page, timeUs: number) =>
  page.evaluate(async (us) => {
    const [{ transport }, { writePlayheadUs }] = await Promise.all([
      import('/src/editor/transport.ts'),
      import('/src/editor/timeline/playhead.ts'),
    ])
    writePlayheadUs(transport.playhead, us)
  }, timeUs)

const history = (page: Page) =>
  page.evaluate(async () => {
    const { editorStore } = await import('/src/editor/editor-store.ts')
    return editorStore.state.history.past.length
  })

const drag = async (page: Page, from: Point, to: Point) => {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await page.mouse.up()
}

type Point = { x: number; y: number }

try {
  const page = await browser.newPage({
    locale: 'en-US',
    viewport: { width: 1366, height: 768 },
  })
  page.on('pageerror', (error) => console.error(error))
  await page.goto(server.resolvedUrls!.local[0])
  await page.getByRole('button', { name: 'New project' }).click()
  await page.waitForURL(/\/editor\//)
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })

  const clips = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add media' }).click()
  await (
    await clips
  ).setFiles([`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`])
  await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')

  const logo = page.waitForEvent('filechooser')
  await tools.getByRole('button', { name: 'Overlay', exact: true }).click()
  await (await logo).setFiles(`${media}/trimo-e2e-logo.png`)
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

  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.keyboard.press('e')
  await page.keyboard.press('t')
  await inspector.getByRole('radio', { name: 'Wipe' }).click()
  await expectProject(
    page,
    (p) => p.clips[0]?.transition?.kind === 'wipe',
    'Transition between the clips'
  )

  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await tools.getByRole('button', { name: 'Filters' }).click()
  await tools.getByRole('button', { name: 'Clip filter' }).click()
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

  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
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

  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await tools.getByRole('button', { name: 'Canvas' }).click()
  await inspector.getByRole('radio', { name: '9:16' }).click()
  await inspector.getByRole('radio', { name: 'Blur', exact: true }).click()
  await inspector.getByRole('slider', { name: 'Blur strength' }).press('End')
  await expectProject(
    page,
    (p) =>
      p.canvas.height > p.canvas.width &&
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
  const steps = await history(page)
  await drag(page, center, { x: center.x + 5, y: center.y + 100 })
  await expectProject(
    page,
    (p) =>
      Math.abs((p.overlays[0]?.transform.x ?? 0) - 0.5) < 0.01 &&
      (p.overlays[0]?.transform.y ?? 0) > 0.55,
    'dragging the overlay moves it and snaps to the vertical center'
  )
  if ((await history(page)) !== steps + 1)
    throw new Error('a preview drag must add exactly one undo step')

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
  const screenshot = process.env.VISUAL_TOOLS_SCREENSHOT
  if (screenshot) await page.screenshot({ path: screenshot })
  await page.mouse.click(frame.x + 4, frame.y + 4)
  const picked = await page.evaluate(async () => {
    const { currentSelection, editorStore } =
      await import('/src/editor/editor-store.ts')
    return currentSelection(editorStore.state)?.scope ?? null
  })
  if (picked !== 'clip')
    throw new Error(`clicking the video selected ${picked}, not the clip`)
  console.log('ok: clicking the video on the preview selects its clip')
} finally {
  await browser.close()
  await server.close()
}
