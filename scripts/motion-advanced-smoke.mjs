import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildVectorScene, VECTOR_SHAPES, primitiveSvg } from '../packages/core/src/vector-scenes.ts'
import { evaluateMotionGraphic } from '../packages/core/src/motion-scenes.ts'
import { RasterCache } from '../packages/web-engine/src/raster-cache.ts'
import { renderAudioVisualizer } from '../apps/mcp/src/tools/audio-visualizer.ts'
const first = {offsetUs:0,x:.2,y:.3,scale:.4,rotation:170,opacity:0}
const second = {...first,offsetUs:1_000_000,x:.8,rotation:-170,opacity:1}
const scene = buildVectorScene({startUs:0,durationUs:2_000_000,layers:VECTOR_SHAPES.map(shape=>({shape,color:'#abcdef',frames:[first,second]}))})
assert.equal(scene.graphics.length,5)
assert.equal(evaluateMotionGraphic(scene.graphics[0],500_000).rotation,180)
assert.equal(evaluateMotionGraphic(scene.graphics[0],500_000).x,.5)
assert.throws(()=>primitiveSvg('rectangle','<script>'))
assert.throws(()=>buildVectorScene({startUs:0,durationUs:2_000_000,layers:[{shape:'ring',color:'#ffffff',frames:[first,{...second,offsetUs:1}]}]}))
const released=[]; const cache=new RasterCache(10,v=>released.push(v))
cache.beginTick(); cache.put('a','a',6); cache.put('b','b',6); cache.endTick(); assert.equal(cache.bytes,12)
cache.beginTick(); assert.equal(cache.get('b'),'b'); cache.endTick(); assert.deepEqual(released,['a']); assert.equal(cache.bytes,6)
cache.put('c','c',2); cache.retain(new Set(['b'])); assert.deepEqual(released,['a','c']); cache.clear(); assert.equal(cache.bytes,0)
console.log('PASS: five vector primitives, angle interpolation, validation, raster-cache pinning, eviction and disposal')
if(process.argv.includes('--raster')){
 const dir=mkdtempSync(join(tmpdir(),'trimo-advanced-'))
 try {
  for(const graphic of scene.graphics){
   const svg=join(dir,graphic.name+'.svg'), png=join(dir,graphic.name+'.png');writeFileSync(svg,graphic.svg)
   execFileSync('ffmpeg',['-v','error','-threads','1','-i',svg,'-frames:v','1','-c:v','png','-pix_fmt','rgba','-threads','1','-y',png]);
   if(process.argv.includes('--rust')){
    const index=Number(graphic.name.split('-')[1]);const binary=fileURLToPath(new URL('../packages/graphics-rs/target/release/trimo-graphics',import.meta.url));
    assert.equal(execFileSync(binary,['shape',VECTOR_SHAPES[index],'#abcdef'],{encoding:'utf8'}).trim(),graphic.svg);
    execFileSync(binary,['raster',VECTOR_SHAPES[index],'#abcdef',png]);
   }
   const rgba=execFileSync('ffmpeg',['-v','error','-i',png,'-f','rawvideo','-pix_fmt','rgba','-'],{maxBuffer:2_000_000});assert.equal(rgba[3],0);assert.ok(rgba.some((v,i)=>i%4===3&&v===255));
  }
  const wav=join(dir,'source.wav');execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=440:duration=0.65','-y',wav]);
  for(const mode of ['spectrum','waveform']){
   const out=join(dir,mode+'.mp4');const chroma=await renderAudioVisualizer(wav,out,{mode,color:'#ffb454',sourceStartUs:0,durationUs:1_033_000,fps:30});assert.equal(chroma,'#00ff00');
   const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',out]));assert.equal(info.streams.length,1);assert.equal(info.streams[0].codec_name,'h264');assert.equal(info.streams[0].nb_frames,'31');assert.ok(Number(info.format.duration)>=1.033);
   const rgb=execFileSync('ffmpeg',['-v','error','-i',out,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:1_000_000});let green=0,orange=0;for(let i=0;i<rgb.length;i+=3){if(rgb[i+1]>180&&rgb[i]<70&&rgb[i+2]<70)green++;if(rgb[i]>160&&rgb[i+1]>75&&rgb[i+1]<220&&rgb[i+2]<150)orange++;}assert.ok(green>1000&&orange>100,`${mode}: green=${green}, orange=${orange}`);
  }
  console.log('PASS: five transparent PNGs; both actual H.264 audio visualizers with chroma and requested duration')
 }finally{rmSync(dir,{recursive:true,force:true})}
}
