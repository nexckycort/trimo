import assert from 'node:assert/strict'
import { buildVectorScene, VECTOR_SHAPES, primitiveShapes } from '../packages/core/src/vector-scenes.ts'
import { evaluateMotionGraphic } from '../packages/core/src/motion-scenes.ts'
import { RasterCache } from '../packages/web-engine/src/raster-cache.ts'
import { rasterizeShapes } from '../apps/mcp/src/graphics/rasterize.ts'
import { assertTransparentWithForeground } from './motion-png.mjs'
const first = {offsetUs:0,x:.2,y:.3,scale:.4,rotation:170,opacity:0}
const second = {...first,offsetUs:1_000_000,x:.8,rotation:-170,opacity:1}
const scene = buildVectorScene({startUs:0,durationUs:2_000_000,layers:VECTOR_SHAPES.map(shape=>({shape,color:'#abcdef',frames:[first,second]}))})
assert.equal(scene.graphics.length,5)
assert.equal(evaluateMotionGraphic(scene.graphics[0],500_000).rotation,180)
assert.equal(evaluateMotionGraphic(scene.graphics[0],500_000).x,.5)
assert.throws(()=>primitiveShapes('rectangle','<script>'))
assert.throws(()=>buildVectorScene({startUs:0,durationUs:2_000_000,layers:[{shape:'ring',color:'#ffffff',frames:[first,{...second,offsetUs:1}]}]}))
const released=[]; const cache=new RasterCache(10,v=>released.push(v))
cache.beginTick(); cache.put('a','a',6); cache.put('b','b',6); cache.endTick(); assert.equal(cache.bytes,12)
cache.beginTick(); assert.equal(cache.get('b'),'b'); cache.endTick(); assert.deepEqual(released,['a']); assert.equal(cache.bytes,6)
cache.put('c','c',2); cache.retain(new Set(['b'])); assert.deepEqual(released,['a','c']); cache.clear(); assert.equal(cache.bytes,0)
console.log('PASS: five vector primitives, angle interpolation, validation, raster-cache pinning, eviction and disposal')
if(process.argv.includes('--raster')){
  for(const graphic of scene.graphics) assertTransparentWithForeground(await rasterizeShapes(graphic.shapes))
  console.log('PASS: five transparent PNGs rasterized by the bundled wasm renderer')
}
