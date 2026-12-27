import type { EffectKind, EngineSegment } from '@trimo/core'

// Mirrors ClipEffects.kt and ClipEffects.swift (ADR 10): same constants, same hash, y pointing down.
const BODIES: Record<EffectKind, string> = {
  glitch: `
  let seed = floor(t * 10);
  let burst = step(0.45, hash(vec2f(seed, 7)));
  let band = floor(uv.y * 18);
  let shift = (hash(vec2f(band, seed + 31)) - 0.5) * 0.16 * k * burst * step(0.6, hash(vec2f(band, seed)));
  let split = 0.012 * k * (0.35 + burst);
  let p = vec2f(uv.x + shift, uv.y);
  color = vec3f(tap(p + vec2f(split, 0)).r, tap(p).g, tap(p - vec2f(split, 0)).b);`,
  shake: `
  let amount = 0.035 * k;
  let offset = amount * vec2f(
    0.6 * sin(t * 41) + 0.4 * sin(t * 27 + 1.7),
    0.6 * sin(t * 37 + 0.5) + 0.4 * sin(t * 23 + 2.9));
  color = tap((uv - 0.5) * (1 - 2 * amount) + 0.5 + offset);`,
  flash: `
  var decay = 1 - fract(t / 0.8);
  decay *= decay;
  color = mix(tap(uv), vec3f(1), k * decay * decay);`,
  zoomPulse: `
  let decay = 1 - fract(t / 0.6);
  color = tap((uv - 0.5) / (1 + 0.18 * k * decay * decay * decay) + 0.5);`,
  vhs: `
  let p = vec2f(uv.x + 0.004 * k * sin(uv.y * 24 + t * 6), uv.y);
  let bleed = 0.006 * k;
  color = vec3f(tap(p + vec2f(bleed, 0)).r, tap(p).g, tap(p - vec2f(bleed, 0)).b);
  color = mix(color, vec3f(luma(color)), 0.25 * k);
  color *= 1 - 0.3 * k * (0.5 + 0.5 * cos(uv.y * 1507.9645));
  color += (hash(floor(uv * size * 0.5) + floor(t * 24) * vec2f(17, 59)) - 0.5) * 0.18 * k;`,
  motionBlur: `
  let reach = 0.05 * k;
  color = vec3f(0);
  for (var i = 0; i < 9; i++) {
    color += tap(vec2f(uv.x + (f32(i) / 8 - 0.5) * reach, uv.y));
  }
  color /= 9;`,
  vignette: `
  let aspect = vec2f(size.x / size.y, 1);
  let reach = length((uv - 0.5) * aspect) / length(0.5 * aspect);
  color = tap(uv) * (1 - 0.85 * k * smoothstep(0.35, 1, reach));`,
  sparkle: `
  color = tap(uv);
  let g = vec2f(0.012 * size.y / size.x, 0.012);
  let glow = max(tap(uv + g) - 0.6, vec3f(0)) + max(tap(uv - g) - 0.6, vec3f(0))
    + max(tap(uv + vec2f(g.x, -g.y)) - 0.6, vec3f(0)) + max(tap(uv + vec2f(-g.x, g.y)) - 0.6, vec3f(0));
  let cells = uv * size / (min(size.x, size.y) / 14);
  let cell = floor(cells);
  let h = hash(cell);
  let s = fract(cells) - 0.5 - (vec2f(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.5;
  var wave = 0.5 + 0.5 * sin(t * 6 + h * 40);
  wave = wave * wave * wave;
  var star = max(0, 1 - abs(s.x) * 12) * max(0, 1 - abs(s.y) * 2.5)
    + max(0, 1 - abs(s.y) * 12) * max(0, 1 - abs(s.x) * 2.5);
  star *= wave * wave * step(0.82, h) * smoothstep(0.35, 0.8, luma(color));
  color += k * (glow * 0.6 + star * 1.2);`,
  mirror: `
  color = mix(tap(uv), tap(vec2f(0.5 - abs(uv.x - 0.5), uv.y)), k);`,
}

export const animatedEffect = (effect: EngineSegment['effect']) =>
  effect !== null &&
  effect.kind !== 'motionBlur' &&
  effect.kind !== 'vignette' &&
  effect.kind !== 'mirror'

export const EFFECT_FLOATS = 4

// Reads the framed clip (a canvas-sized texture) and draws it with the effect. effect: width and height in pixels, seconds since the clip starts, intensity.
export const effectShader = (kind: EffectKind, fullscreen: string) => `
@group(0) @binding(0) var linearSampler: sampler;
@group(0) @binding(1) var<uniform> effect: vec4f;
@group(0) @binding(2) var framed: texture_2d<f32>;
${fullscreen}

fn tap(p: vec2f) -> vec3f {
  return textureSampleLevel(framed, linearSampler, clamp(p, vec2f(0), vec2f(1)), 0).rgb;
}

fn hash(p: vec2f) -> f32 {
  var q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

fn luma(color: vec3f) -> f32 {
  return dot(color, vec3f(0.2126, 0.7152, 0.0722));
}

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  let uv = input.uv;
  let size = effect.xy;
  let t = effect.z;
  let k = effect.w;
  var color: vec3f;
${BODIES[kind]}
  return vec4f(clamp(color, vec3f(0), vec3f(1)), 1);
}
`

export const writeEffect = (
  out: Float32Array,
  segment: Pick<EngineSegment, 'effect' | 'startUs'>,
  timeUs: number,
  width: number,
  height: number
) => {
  out[0] = width
  out[1] = height
  out[2] = Math.max(0, timeUs - segment.startUs) / 1_000_000
  out[3] = segment.effect?.intensity ?? 0
}
