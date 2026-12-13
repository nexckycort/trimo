import assert from 'node:assert/strict'
import { buildMotionScene, evaluateMotionGraphic } from '../packages/core/src/motion-scenes.ts'
import { rasterizeShapes } from '../apps/mcp/src/graphics/rasterize.ts'
import { assertTransparentWithForeground, decodePng } from './motion-png.mjs'

const base = { title: 'Journey', subtitle: 'Colombia', startUs: 0, durationUs: 3_000_000 }
for (const preset of ['title','lowerThird','credits','telemetry']) {
  const scene = buildMotionScene({ ...base, preset })
  assert.equal(scene.texts.length, 2)
  assert.equal(scene.graphics.length, 0)
}
const route = buildMotionScene({ ...base, preset: 'route', aspect: 16/9, points: [{x:0,y:0},{x:1,y:1}] })
const marker = route.graphics[1]
assert.ok(Math.abs(evaluateMotionGraphic(marker,1_500_000).x - .5) < .001)
assert.deepEqual(evaluateMotionGraphic(marker,0),marker.frames[0])
assert.throws(() => buildMotionScene({...base,preset:'waveform',samples:[-1,1]}))
assert.throws(() => buildMotionScene({...base,preset:'title',accent:'<script>'}))
assert.throws(() => buildMotionScene({...base,preset:'route',durationUs:500_000,points:Array.from({length:40},()=>({x:0,y:0}))}))
const wave = buildMotionScene({...base,preset:'waveform',samples:[0,.5,1,.3]})
assert.equal(wave.graphics.length,1)
console.log('PASS: six presets, deterministic evaluation and input validation')
if (process.argv.includes('--raster')) {
  for (const graphic of [...route.graphics,...wave.graphics]) {
    const png = await rasterizeShapes(graphic.shapes)
    const { width, height } = decodePng(png)
    assert.deepEqual([width, height], [512, 512])
    assertTransparentWithForeground(png)
    console.log(`PASS: ${graphic.name} PNG with transparent background and opaque foreground`)
  }
}
