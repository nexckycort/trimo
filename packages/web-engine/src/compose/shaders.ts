import { cutoutWgsl } from '../cutout/effect.ts'
import { layerLookShader } from '../look/shader.ts'
import { GLITCH_SHIFT, GLITCH_SLICES, GLITCH_SPLIT } from './transition.ts'

export type SourceKind = 'video' | 'image'

export const fullscreen = `
struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vertex(@builtin(vertex_index) index: u32) -> Vertex {
  let uv = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return Vertex(vec4f(uv * vec2f(2, -2) + vec2f(-1, 1), 0, 1), uv);
}
`

const rotateUv = `
fn rotate(uv: vec2f, rotation: f32) -> vec2f {
  switch u32(rotation) {
    case 90u: { return vec2f(uv.y, 1 - uv.x); }
    case 180u: { return 1 - uv; }
    case 270u: { return vec2f(1 - uv.y, uv.x); }
    default: { return uv; }
  }
}
`

export const scaleVideoShader = `
${fullscreen}
${rotateUv}
override rotation: f32;
@group(0) @binding(0) var source: texture_external;
@group(0) @binding(1) var linearSampler: sampler;

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  let color = textureSampleBaseClampToEdge(source, linearSampler, rotate(input.uv, rotation));
  return vec4f(color.rgb * color.a, 1);
}
`

const source = (kind: SourceKind) =>
  kind === 'video'
    ? `
@group(0) @binding(0) var source: texture_external;

${rotateUv}

fn sampleSourceAt(picture: vec2f, uv: vec2f, rotation: f32) -> vec4f {
  let at = rotate(picture, rotation);
  let color = textureSampleBaseClampToEdge(source, linearSampler, at);
  if (look.tone.z == 0) { return premultiplyLook(color, uv); }
  let reach = sharpenStep(vec2f(textureDimensions(source)));
  let around = textureSampleBaseClampToEdge(source, linearSampler, at + vec2f(reach.x, 0)) +
    textureSampleBaseClampToEdge(source, linearSampler, at - vec2f(reach.x, 0)) +
    textureSampleBaseClampToEdge(source, linearSampler, at + vec2f(0, reach.y)) +
    textureSampleBaseClampToEdge(source, linearSampler, at - vec2f(0, reach.y));
  return premultiplyLook(vec4f(sharpen(color.rgb, around.rgb * 0.25), color.a), uv);
}
`
    : `
@group(0) @binding(0) var source: texture_2d<f32>;

fn sampleSourceAt(picture: vec2f, uv: vec2f, rotation: f32) -> vec4f {
  let color = textureSampleLevel(source, linearSampler, picture, 0);
  if (look.effects.w == 0 || color.a == 0) { return color; }
  if (look.tone.z == 0) { return premultiplyLook(vec4f(color.rgb / color.a, color.a), uv); }
  let reach = sharpenStep(vec2f(textureDimensions(source)));
  let around = textureSampleLevel(source, linearSampler, picture + vec2f(reach.x, 0), 0) +
    textureSampleLevel(source, linearSampler, picture - vec2f(reach.x, 0), 0) +
    textureSampleLevel(source, linearSampler, picture + vec2f(0, reach.y), 0) +
    textureSampleLevel(source, linearSampler, picture - vec2f(0, reach.y), 0);
  let sharpened = min(sharpen(color.rgb, around.rgb * 0.25), vec3f(color.a));
  return premultiplyLook(vec4f(sharpened / color.a, color.a), uv);
}
`

const lookedSource = (kind: SourceKind) => `
${layerLookShader}
${source(kind)}

fn premultiplyLook(color: vec4f, uv: vec2f) -> vec4f {
  let graded = applyLayerLook(color, uv);
  return vec4f(clamp(graded.rgb, vec3f(0), vec3f(1)) * graded.a, graded.a);
}

fn sampleSource(uv: vec2f, rotation: f32) -> vec4f {
  return sampleSourceAt(uv, uv, rotation);
}

fn stabilized(uv: vec2f, toSourceX: vec4f, toSourceY: vec4f) -> vec2f {
  let point = vec3f(uv, 1);
  return vec2f(dot(toSourceX.xyz, point), dot(toSourceY.xyz, point));
}
`

export const framingShader = (kind: SourceKind) => `
struct Framing {
  toSourceX: vec4f,
  toSourceY: vec4f,
  crop: vec4f,
  edge: vec4f,
  background: vec4f,
  fill: vec4f,
  stabilizeX: vec4f,
  stabilizeY: vec4f,
}

@group(1) @binding(0) var linearSampler: sampler;
@group(1) @binding(1) var<uniform> framing: Framing;
@group(1) @binding(2) var blurred: texture_2d<f32>;
${fullscreen}
${lookedSource(kind)}

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  let point = vec3f(input.uv, 1);
  let at = vec2f(dot(framing.toSourceX.xyz, point), dot(framing.toSourceY.xyz, point));
  let picture = clamp(at, framing.crop.xy, framing.crop.zw);
  let inside = min(at - framing.crop.xy, framing.crop.zw - at) / framing.edge.xy;
  let coverage = clamp(min(inside.x, inside.y) + 0.5, 0, 1) * framing.edge.z * maskCoverage(picture, framing.edge.x);
  let blur = textureSampleLevel(blurred, linearSampler, input.uv * framing.fill.xy + framing.fill.zw, 0).rgb;
  let background = mix(framing.background.rgb, blur, framing.background.a);
  let foreground = sampleSourceAt(stabilized(picture, framing.stabilizeX, framing.stabilizeY), picture, framing.edge.w);
  return vec4f(background * (1 - foreground.a * coverage) + foreground.rgb * coverage, 1);
}
`

export const downsampleShader = (kind: SourceKind) => `
struct Downsample {
  texel: vec4f,
  stabilizeX: vec4f,
  stabilizeY: vec4f,
}

@group(1) @binding(0) var linearSampler: sampler;
@group(1) @binding(1) var<uniform> downsample: Downsample;
${fullscreen}
${lookedSource(kind)}

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  let texel = downsample.texel;
  var sum = vec3f(0);
  for (var y = 0; y < 4; y++) {
    for (var x = 0; x < 4; x++) {
      let offset = (vec2f(f32(x), f32(y)) + 0.5) / 4 - 0.5;
      let picture = clamp(input.uv + offset * texel.xy, vec2f(0), vec2f(1));
      sum += sampleSourceAt(stabilized(picture, downsample.stabilizeX, downsample.stabilizeY), picture, texel.z).rgb;
    }
  }
  return vec4f(sum / 16, 1);
}
`

export const blurShader = `
@group(1) @binding(0) var linearSampler: sampler;
@group(1) @binding(1) var<uniform> blurStep: vec4f;
@group(0) @binding(0) var source: texture_2d<f32>;
${fullscreen}

fn tap(uv: vec2f) -> vec3f {
  return textureSampleLevel(source, linearSampler, uv, 0).rgb;
}

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  let uv = input.uv;
  let s = blurStep.xy;
  var sum = tap(uv) * 0.2042;
  sum += (tap(uv + s) + tap(uv - s)) * 0.1802;
  sum += (tap(uv + 2 * s) + tap(uv - 2 * s)) * 0.1238;
  sum += (tap(uv + 3 * s) + tap(uv - 3 * s)) * 0.0663;
  sum += (tap(uv + 4 * s) + tap(uv - 4 * s)) * 0.0276;
  return vec4f(sum, 1);
}
`

export const transitionShader = `
struct Layer {
  offset: vec2f,
  zoom: f32,
  weight: f32,
  blur: vec2f,
  turn: vec2f,
}

struct Transition {
  layers: array<Layer, 2>,
  wipe: vec4f,
  effect: vec4f,
}

@group(0) @binding(0) var linearSampler: sampler;
@group(0) @binding(1) var<uniform> transition: Transition;
@group(0) @binding(2) var outgoing: texture_2d<f32>;
@group(0) @binding(3) var incoming: texture_2d<f32>;
${fullscreen}

fn place(uv: vec2f, layer: Layer, aspect: f32) -> vec2f {
  var d = (uv - layer.offset - 0.5) * vec2f(aspect, 1);
  d = vec2f(layer.turn.x * d.x + layer.turn.y * d.y, layer.turn.x * d.y - layer.turn.y * d.x);
  return d / vec2f(aspect, 1) / layer.zoom + 0.5;
}

fn inside(at: vec2f) -> f32 {
  return select(0.0, 1.0, all(at >= vec2f(0)) && all(at <= vec2f(1)));
}

fn texel(picture: texture_2d<f32>, at: vec2f) -> vec3f {
  return textureSampleLevel(picture, linearSampler, clamp(at, vec2f(0), vec2f(1)), 0).rgb;
}

fn glitched(picture: texture_2d<f32>, at: vec2f, uv: vec2f, glitch: vec2f) -> vec3f {
  let slice = min(floor(uv.y * ${GLITCH_SLICES}.0), ${GLITCH_SLICES - 1}.0);
  let jitter = fract(slice * 0.754877 + glitch.y * 0.56984) * 2.0 - 1.0;
  let shifted = at + vec2f(jitter * ${GLITCH_SHIFT} * glitch.x, 0);
  let split = vec2f(${GLITCH_SPLIT} * glitch.x, 0);
  return vec3f(texel(picture, shifted + split).r, texel(picture, shifted).g, texel(picture, shifted - split).b);
}

fn shade(picture: texture_2d<f32>, at: vec2f, blur: vec2f, uv: vec2f) -> vec3f {
  let glitch = transition.effect.zw;
  if (glitch.x > 0) {
    return glitched(picture, at, uv, glitch);
  }
  if (blur.x <= 0) {
    return textureSampleLevel(picture, linearSampler, at, 0).rgb;
  }
  var color = vec3f(0);
  for (var tap = 0; tap < 16; tap++) {
    let radius = sqrt((f32(tap) + 0.5) / 16);
    let angle = f32(tap) * 2.39996;
    let offset = vec2f(cos(angle), sin(angle)) * radius * blur;
    color += textureSampleLevel(picture, linearSampler, clamp(at + offset, vec2f(0), vec2f(1)), 0).rgb;
  }
  return color / 16;
}

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  let leaving = transition.layers[0];
  let entering = transition.layers[1];
  let aspect = transition.effect.x;
  let leavingAt = place(input.uv, leaving, aspect);
  let enteringAt = place(input.uv, entering, aspect);
  let wipe = transition.wipe;
  let reached = smoothstep(wipe.x - wipe.z, wipe.x + wipe.z, input.uv.x);
  let mask = mix(1.0, 1.0 - reached, wipe.y);
  var color = vec3f(transition.effect.y);
  color = mix(color, shade(outgoing, leavingAt, leaving.blur, input.uv), leaving.weight * inside(leavingAt));
  color = mix(color, shade(incoming, enteringAt, entering.blur, input.uv), entering.weight * inside(enteringAt) * mask);
  return vec4f(color, 1);
}
`

export const overlayShader = (
  kind: SourceKind,
  blended: boolean,
  cutout: boolean
) => `
struct Overlay {
  toCanvasX: vec4f,
  toCanvasY: vec4f,
  size: vec4f,
  blend: vec4f,
}

struct Placed {
  @builtin(position) position: vec4f,
  @location(0) local: vec2f,
}

@group(1) @binding(0) var linearSampler: sampler;
@group(1) @binding(1) var<uniform> overlay: Overlay;
@group(1) @binding(2) var backdrop: texture_2d<f32>;
${lookedSource(kind)}
${cutout ? `@group(3) @binding(0) var matte: texture_external;\n${cutoutWgsl}` : ''}

@vertex fn vertex(@builtin(vertex_index) index: u32) -> Placed {
  let corner = vec2f(f32(index & 1u), f32(index >> 1u));
  let pad = vec2f(overlay.toCanvasX.w, overlay.toCanvasY.w);
  let local = mix(-pad, 1 + pad, corner);
  let point = vec3f(local, 1);
  let uv = vec2f(dot(overlay.toCanvasX.xyz, point), dot(overlay.toCanvasY.xyz, point));
  return Placed(vec4f(uv.x * 2 - 1, 1 - uv.y * 2, 0, 1), local);
}

fn blendWith(base: vec3f, top: vec3f, mode: u32) -> vec3f {
  switch mode {
    case 1u: { return base * top; }
    case 2u: { return base + top - base * top; }
    case 3u: { return select(1 - 2 * (1 - base) * (1 - top), 2 * base * top, base <= vec3f(0.5)); }
    case 4u: { return max(base, top); }
    case 5u: { return min(base, top); }
    default: { return top; }
  }
}

@fragment fn fragment(input: Placed) -> @location(0) vec4f {
  let inside = min(input.local, 1 - input.local) * overlay.size.xy;
  let coverage = clamp(min(inside.x, inside.y) + 0.5, 0, 1) * overlay.size.z;
  let local = clamp(input.local, vec2f(0), vec2f(1));
  let color = sampleSource(local, overlay.size.w) * maskCoverage(local, 1 / look.sizeAndShape.x)${cutout ? ' * cutoutAlpha(1.0, matte, linearSampler, local, overlay.blend.y)' : ''};
  let alpha = color.a * coverage;
  ${
    blended
      ? `let base = textureLoad(backdrop, vec2i(input.position.xy), 0).rgb;
  let top = color.rgb / max(color.a, 1e-5);
  return vec4f(mix(base, blendWith(base, top, u32(overlay.blend.x)), alpha), 1);`
      : 'return vec4f(color.rgb * coverage, alpha);'
  }
}
`
