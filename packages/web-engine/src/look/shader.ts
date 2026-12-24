export const layerLookShader = `
@group(2) @binding(0) var<uniform> look: Look;
@group(2) @binding(1) var colorCube: texture_3d<f32>;
@group(2) @binding(2) var cubeSampler: sampler;

struct Look {
  adjust: mat4x4f,
  key: vec4f,
  effects: vec4f,
  sizeAndShape: vec4f,
  preset: mat4x4f,
  tone: vec4f,
  maskX: vec4f,
  maskY: vec4f,
  maskExtent: vec4f,
}

// Sharpen, shadows and highlights mirror LookEffects.kt and LookKernels in Look.swift.
fn sharpenStep(size: vec2f) -> vec2f {
  return max(1.0, min(size.x, size.y) / 720.0) / size;
}

fn sharpen(center: vec3f, around: vec3f) -> vec3f {
  return clamp(center + (center - around) * look.tone.z * 1.5, vec3f(0), vec3f(1));
}

fn tone(rgb: vec3f) -> vec3f {
  let luma = dot(rgb, vec3f(0.2126, 0.7152, 0.0722));
  let lift = look.tone.x * (1 - smoothstep(0.0, 0.55, luma)) + look.tone.y * smoothstep(0.45, 1.0, luma);
  return clamp(rgb + lift * 0.25, vec3f(0), vec3f(1));
}

fn dot2(p: vec2f) -> f32 {
  return dot(p, p);
}

fn heart(q: vec2f) -> f32 {
  let p = vec2f(abs(q.x), q.y) * 1.25 + vec2f(0, 0.6);
  if (p.y + p.x > 1) {
    return (length(p - vec2f(0.25, 0.75)) - 0.353553) / 1.25;
  }
  return sqrt(min(dot2(p - vec2f(0, 1)), dot2(p - 0.5 * max(p.x + p.y, 0)))) *
    sign(p.x - p.y) / 1.25;
}

fn star(q: vec2f) -> f32 {
  let k1 = vec2f(0.809017, -0.587785);
  let k2 = vec2f(-0.809017, -0.587785);
  var p = vec2f(abs(q.x), q.y);
  p -= 2 * max(dot(k1, p), 0) * k1;
  p -= 2 * max(dot(k2, p), 0) * k2;
  p = vec2f(abs(p.x), p.y - 0.5);
  let edge = 0.45 * vec2f(-k1.y, k1.x) - vec2f(0, 1);
  let h = clamp(dot(p, edge) / dot2(edge), 0, 0.5);
  return length(p - edge * h) * sign(p.y * edge.x - p.x * edge.y);
}

fn shapeDistance(q: vec2f, extent: vec2f, shape: f32) -> f32 {
  switch u32(shape) {
    case 2u: {
      let d = abs(q) - extent;
      return length(max(d, vec2f(0))) + min(max(d.x, d.y), 0);
    }
    case 3u: { return heart(q); }
    case 4u: { return star(q); }
    case 5u: { return -q.y; }
    case 6u: { return abs(q.y) - extent.y; }
    default: { return length(q) - 0.5; }
  }
}

fn maskCoverage(uv: vec2f, uvPerPixel: f32) -> f32 {
  let shape = look.sizeAndShape.z;
  if (shape == 0) { return 1; }
  let point = vec3f(uv, 1);
  let q = vec2f(dot(look.maskX.xyz, point), dot(look.maskY.xyz, point));
  let pixel = uvPerPixel * length(vec2f(look.maskX.x, look.maskY.x));
  let distance = shapeDistance(q, look.maskExtent.xy, abs(shape));
  let inside = 1 - smoothstep(-max(look.maskX.w, pixel), max(look.maskY.w, pixel), distance);
  return select(inside, 1 - inside, shape < 0);
}

fn applyLayerLook(color: vec4f, uv: vec2f) -> vec4f {
  if (look.effects.w == 0) { return color; }

  var rgb = color.rgb;
  var alpha = color.a;
  if (look.effects.w == 2) {
    rgb = clamp((look.preset * vec4f(rgb, 1)).rgb, vec3f(0), vec3f(1));
  }
  if (look.effects.z >= 0) {
    let cbcr = vec2f(
      dot(rgb, vec3f(-0.100644, -0.338572, 0.439216)),
      dot(rgb, vec3f(0.439216, -0.398942, -0.040274))
    ) + 0.5;
    let base = distance(look.key.xy, cbcr) - look.key.z;
    alpha *= pow(clamp(base / max(look.key.w, 0.0001), 0, 1), 1.5);
    let spill = pow(clamp(base / max(look.effects.z, 0.0001), 0, 1), 1.5);
    rgb = mix(vec3f(dot(rgb, vec3f(0.2126, 0.7152, 0.0722))), rgb, spill);
  }

  rgb = (look.adjust * vec4f(rgb, 1)).rgb;
  let intensity = look.effects.x;
  let vignette = look.effects.y;
  let size = look.sizeAndShape.xy;
  let toned = look.tone.x != 0 || look.tone.y != 0;
  if (intensity > 0 || vignette != 0 || look.effects.z >= 0 || toned) {
    rgb = clamp(rgb, vec3f(0), vec3f(1));
  }
  if (toned) {
    rgb = tone(rgb);
  }
  if (intensity > 0) {
    let n = f32(textureDimensions(colorCube).x);
    let coordinate = (rgb * (n - 1) + 0.5) / n;
    rgb = mix(rgb, textureSampleLevel(colorCube, cubeSampler, coordinate, 0).rgb, intensity);
  }
  if (vignette != 0) {
    let ramp = clamp((length((uv - 0.5) * size) / (0.5 * length(size)) - 0.4) / 0.6, 0, 1);
    rgb = mix(rgb, vec3f(select(1.0, 0.0, vignette > 0)), abs(vignette) * ramp);
  }
  return vec4f(rgb, alpha);
}
`
