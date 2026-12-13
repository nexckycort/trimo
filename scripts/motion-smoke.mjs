import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildMotionScene, evaluateMotionGraphic } from '../packages/core/src/motion-scenes.ts'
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
  const dir = mkdtempSync(join(tmpdir(),'trimo-motion-smoke-'))
  try {
    for (const graphic of [...route.graphics,...wave.graphics]) {
      const src = join(dir,graphic.name+'.svg'), dst = join(dir,graphic.name+'.png')
      writeFileSync(src,graphic.svg)
      execFileSync('ffmpeg',['-nostdin','-v','error','-threads','1','-i',src,'-frames:v','1','-c:v','png','-pix_fmt','rgba','-threads','1','-y',dst])
      const png = readFileSync(dst)
      assert.equal(png.readUInt32BE(16),512)
      assert.equal(png.readUInt32BE(20),512)
      assert.equal(png[25],6)
      const rgba = execFileSync('ffmpeg',['-v','error','-i',dst,'-f','rawvideo','-pix_fmt','rgba','-'],{maxBuffer:2_000_000})
      assert.equal(rgba[3],0)
      assert.ok(rgba.some((value,i)=>i%4===3 && value===255))
      console.log(`PASS: ${graphic.name} PNG with transparent background and opaque foreground`)
    }
  } finally { rmSync(dir,{recursive:true,force:true}) }
}
