import assert from 'node:assert/strict'
import { createBoundedCache, pixelStats, sampleTimes } from '../apps/web/src/agent/iteration/math.ts'
import { resolveRange } from '../packages/web-engine/src/export/range.ts'
import { frameCount, frameTimeUs, frameTiming } from '../packages/web-engine/src/export/timing.ts'
let passed = 0
function test(name, fn) { fn(); passed++; console.log(`ok ${passed} - ${name}`) }
test('half-open sample boundaries',()=>{assert.deepEqual(sampleTimes({startUs:100,endUs:201},3),[100,150,200]);assert.deepEqual(sampleTimes({startUs:9,endUs:10},24),[9]);assert.throws(()=>sampleTimes({startUs:5,endUs:5},3))})
test('pixel luminance and palette',()=>{const data=new Uint8ClampedArray([0,0,0,255,255,255,255,255]);const stats=pixelStats(data);assert.equal(stats.darkFraction,0.5);assert.ok(Math.abs(stats.meanLuminance-0.5)<1e-10);assert.deepEqual(stats.palette,[{color:'#000000',fraction:0.5},{color:'#ffffff',fraction:0.5}])})
test('LRU memory accounting and eviction',()=>{const c=createBoundedCache(10);c.set('a',1,4);c.set('b',2,4);assert.equal(c.get('a'),1);c.set('c',3,4);assert.equal(c.get('b'),undefined);assert.equal(c.bytes,8);c.set('a',4,2);assert.equal(c.bytes,6);c.set('too-big',5,20);assert.equal(c.get('too-big'),undefined);c.clear();assert.equal(c.bytes,0)})
test('range bounds and output/source clock separation',()=>{assert.deepEqual(resolveRange(10),{startUs:0,endUs:10});const range=resolveRange(8e6,{startUs:2250000,endUs:3500000});const duration=range.endUs-range.startUs;assert.equal(frameCount(duration,12),15);assert.equal(range.startUs+frameTimeUs(0,12),2250000);const last=frameTiming(14,12,duration);assert.equal(last.timestamp+last.duration,duration);for(const invalid of [{startUs:-1,endUs:2},{startUs:2,endUs:2},{startUs:0,endUs:11},{startUs:0.5,endUs:10}])assert.throws(()=>resolveRange(10,invalid))})
console.log(`${passed} smoke tests passed`)
