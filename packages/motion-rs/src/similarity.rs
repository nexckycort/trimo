use crate::math::{floor, sqrt};

const ROUNDS: usize = 64;
const INLIER_PX: f64 = 1.0;
const MIN_INLIERS: usize = 8;
const MIN_INLIER_SHARE: f64 = 0.3;
const SEED: u32 = 0x9e37_79b9;
const PRIOR_MARGIN: f64 = 1.2;

#[derive(Clone, Copy)]
pub struct Similarity {
    pub a: f64,
    pub b: f64,
    pub tx: f64,
    pub ty: f64,
}

impl Similarity {
    pub const IDENTITY: Similarity = Similarity {
        a: 1.0,
        b: 0.0,
        tx: 0.0,
        ty: 0.0,
    };
}

pub fn fit_similarity(
    from: &[f32],
    to: &[f32],
    weights: &[f32],
    count: usize,
    prior: Option<&Similarity>,
    out: &mut Similarity,
) -> f64 {
    if count < MIN_INLIERS {
        return 0.0;
    }
    let mut state = SEED;
    let mut random = || {
        state = state.wrapping_add(0x6d2b_79f5);
        let mut mixed = (state ^ (state >> 15)).wrapping_mul(1 | state);
        mixed = mixed.wrapping_add((mixed ^ (mixed >> 7)).wrapping_mul(61 | mixed)) ^ mixed;
        (mixed ^ (mixed >> 14)) as f64 / 4_294_967_296.0
    };
    let mut best = 0.0;
    let mut kept_fit = Similarity::IDENTITY;
    for _ in 0..ROUNDS {
        let first = floor(random() * count as f64) as usize;
        let second = (first + 1 + floor(random() * (count - 1) as f64) as usize) % count;
        if !solve_pair(from, to, first, second, out) {
            continue;
        }
        let support = support_of(from, to, weights, count, out);
        if support <= best {
            continue;
        }
        best = support;
        kept_fit = *out;
    }
    let kept = prior.map_or(0.0, |prior| support_of(from, to, weights, count, prior));
    *out = match prior {
        Some(prior) if best <= PRIOR_MARGIN * kept => *prior,
        _ => kept_fit,
    };
    let total = weights[..count].iter().fold(0.0, |sum, w| sum + *w as f64);
    if best.max(kept) < MIN_INLIER_SHARE * total {
        return 0.0;
    }
    for _ in 0..2 {
        if !least_squares(from, to, weights, count, out) {
            return 0.0;
        }
    }
    let share = support_of(from, to, weights, count, out) / total;
    if inliers_of(from, to, count, out) >= MIN_INLIERS
        && share >= MIN_INLIER_SHARE
        && sqrt(out.a * out.a + out.b * out.b) > 0.0
    {
        share
    } else {
        0.0
    }
}

#[inline(always)]
fn squared_residual(from: &[f32], to: &[f32], index: usize, fit: &Similarity) -> f64 {
    let x = from[2 * index] as f64;
    let y = from[2 * index + 1] as f64;
    let u = fit.a * x - fit.b * y + fit.tx - to[2 * index] as f64;
    let v = fit.b * x + fit.a * y + fit.ty - to[2 * index + 1] as f64;
    u * u + v * v
}

fn support_of(from: &[f32], to: &[f32], weights: &[f32], count: usize, fit: &Similarity) -> f64 {
    (0..count)
        .filter(|index| squared_residual(from, to, *index, fit) <= INLIER_PX * INLIER_PX)
        .fold(0.0, |support, index| support + weights[index] as f64)
}

fn inliers_of(from: &[f32], to: &[f32], count: usize, fit: &Similarity) -> usize {
    (0..count)
        .filter(|index| squared_residual(from, to, *index, fit) <= INLIER_PX * INLIER_PX)
        .count()
}

fn solve_pair(from: &[f32], to: &[f32], first: usize, second: usize, out: &mut Similarity) -> bool {
    let fx = from[2 * second] as f64 - from[2 * first] as f64;
    let fy = from[2 * second + 1] as f64 - from[2 * first + 1] as f64;
    let tx = to[2 * second] as f64 - to[2 * first] as f64;
    let ty = to[2 * second + 1] as f64 - to[2 * first + 1] as f64;
    let length = fx * fx + fy * fy;
    if length < 1.0 {
        return false;
    }
    out.a = (fx * tx + fy * ty) / length;
    out.b = (fx * ty - fy * tx) / length;
    out.tx = to[2 * first] as f64
        - (out.a * from[2 * first] as f64 - out.b * from[2 * first + 1] as f64);
    out.ty = to[2 * first + 1] as f64
        - (out.b * from[2 * first] as f64 + out.a * from[2 * first + 1] as f64);
    true
}

fn least_squares(
    from: &[f32],
    to: &[f32],
    weights: &[f32],
    count: usize,
    fit: &mut Similarity,
) -> bool {
    let mut n = 0.0;
    let mut inliers = 0;
    let (mut fx, mut fy, mut tx, mut ty) = (0.0, 0.0, 0.0, 0.0);
    for index in 0..count {
        if squared_residual(from, to, index, fit) > INLIER_PX * INLIER_PX {
            continue;
        }
        let weight = weights[index] as f64;
        inliers += 1;
        n += weight;
        fx += weight * from[2 * index] as f64;
        fy += weight * from[2 * index + 1] as f64;
        tx += weight * to[2 * index] as f64;
        ty += weight * to[2 * index + 1] as f64;
    }
    if inliers < 2 {
        return false;
    }
    fx /= n;
    fy /= n;
    tx /= n;
    ty /= n;
    let (mut spread, mut along, mut across) = (0.0, 0.0, 0.0);
    for index in 0..count {
        if squared_residual(from, to, index, fit) > INLIER_PX * INLIER_PX {
            continue;
        }
        let weight = weights[index] as f64;
        let x = from[2 * index] as f64 - fx;
        let y = from[2 * index + 1] as f64 - fy;
        let u = to[2 * index] as f64 - tx;
        let v = to[2 * index + 1] as f64 - ty;
        spread += weight * (x * x + y * y);
        along += weight * (x * u + y * v);
        across += weight * (x * v - y * u);
    }
    if spread == 0.0 {
        return false;
    }
    let a = along / spread;
    let b = across / spread;
    fit.a = a;
    fit.b = b;
    fit.tx = tx - (a * fx - b * fy);
    fit.ty = ty - (b * fx + a * fy);
    true
}
