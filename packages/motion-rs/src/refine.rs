use crate::math::sqrt;
use crate::similarity::Similarity;
use crate::Level;
use alloc::vec::Vec;

const PARAMS: usize = 6;
const PACKED: usize = PARAMS * (PARAMS + 1) / 2;
const LEVEL: usize = 1;
const ITERATIONS: usize = 6;
const MODEL_ITERATIONS: usize = 3;
const NORMAL_MEAN: f64 = 128.0;
const NORMAL_DEVIATION: f64 = 48.0;
const MIN_DEVIATION: f64 = 2.0;
const MIN_GRADIENT: f32 = 4.0;
const MIN_HUBER: f64 = 4.0;
const HUBER_PER_MAD: f64 = 1.345 * 1.4826;
const INITIAL_HUBER: f64 = 30.0;
const BINS: usize = 128;
const BINS_PER_UNIT: f32 = 2.0;
const DAMPING: f64 = 1e-4;
const MIN_PIVOT: f64 = 1e-9;
const MIN_STEP_LINEAR: f64 = 2e-5;
const MIN_STEP_PIXELS: f64 = 0.005;
const MIN_TEXTURED: f64 = 0.05;
const MIN_PIXELS: usize = 24;
const MAX_MEAN_ERROR: f64 = 40.0;
const INLIER_ERROR: f32 = 12.0;
const MIN_SHARE: f64 = 0.2;
const BORDER_BASE: f32 = 0.5;
const MODEL_GAIN: f64 = 0.01;
const MODEL_FLOOR: f64 = 0.01;
const MAX_TURN: f64 = 0.05;
const MAX_ZOOM: f64 = 0.05;

#[derive(Clone, Copy)]
pub(crate) struct Tone {
    scale: f32,
    shift: f32,
}

impl Tone {
    pub(crate) const NEUTRAL: Tone = Tone {
        scale: 1.0,
        shift: 0.0,
    };
}

pub(crate) fn tone_of(image: &[f32]) -> Tone {
    let (sum, squares) = image.iter().fold((0.0, 0.0), |(sum, squares), value| {
        let value = *value as f64;
        (sum + value, squares + value * value)
    });
    let mean = sum / image.len() as f64;
    let deviation = sqrt((squares / image.len() as f64 - mean * mean).max(0.0));
    if deviation < MIN_DEVIATION {
        return Tone::NEUTRAL;
    }
    let scale = NORMAL_DEVIATION / deviation;
    Tone {
        scale: scale as f32,
        shift: (NORMAL_MEAN - mean * scale) as f32,
    }
}

#[derive(Clone, Copy, PartialEq)]
enum Pass {
    Error,
    Gradient,
    Hessian,
}

#[derive(Clone, Copy, PartialEq)]
enum Model {
    Similarity,
    Rigid,
    Shift,
}

pub(crate) struct Refined {
    pub(crate) similarity: Similarity,
    pub(crate) share: f64,
    pub(crate) clamped: bool,
}

pub(crate) struct Frames<'a> {
    pub(crate) previous: &'a [Level],
    pub(crate) current: &'a [Level],
    pub(crate) tones: [Tone; 2],
}

#[derive(Clone, Copy)]
struct Sample {
    rx: f32,
    ry: f32,
    value: f32,
    gx: f32,
    gy: f32,
    border: f32,
}

pub(crate) struct Refiner {
    samples: Vec<Sample>,
    params: [f64; PARAMS],
    normal: [f64; PARAMS * PARAMS],
    rhs: [f64; PARAMS],
    step: [f64; PARAMS],
    hessian: [f64; PACKED],
    histogram: [u32; BINS],
    level: usize,
    huber: f64,
    mean_error: f64,
    used: usize,
    sampled: usize,
    inliers: usize,
}

impl Refiner {
    pub(crate) fn new(pyramid: &[Level]) -> Refiner {
        let level = &pyramid[LEVEL.min(pyramid.len() - 1)];
        Refiner {
            samples: Vec::with_capacity(level.width * level.height),
            params: [0.0; PARAMS],
            normal: [0.0; PARAMS * PARAMS],
            rhs: [0.0; PARAMS],
            step: [0.0; PARAMS],
            hessian: [0.0; PACKED],
            histogram: [0; BINS],
            level: 0,
            huber: INITIAL_HUBER,
            mean_error: 0.0,
            used: 0,
            sampled: 0,
            inliers: 0,
        }
    }

    pub(crate) fn refine(&mut self, frames: &Frames, start: &Similarity) -> Option<Refined> {
        self.level = LEVEL.min(frames.previous.len() - 1);
        let level = &frames.previous[self.level];
        let finest = &frames.previous[0];
        let scale_x = level.width as f64 / finest.width as f64;
        let scale_y = level.height as f64 / finest.height as f64;
        self.params = [
            start.a - 1.0,
            start.b,
            start.tx * scale_x,
            start.ty * scale_y,
            0.0,
            0.0,
        ];
        self.sample(frames);
        if !self.solve(frames, Model::Similarity, ITERATIONS)
            || !self.params.iter().all(|value| value.is_finite())
        {
            return None;
        }
        self.keep_simplest_model(frames);
        self.accumulate(frames, Pass::Error);
        let share = if self.used == 0 {
            0.0
        } else {
            self.inliers as f64 / self.used as f64
        };
        let textured = self.used as f64 >= self.sampled as f64 * MIN_TEXTURED;
        if !textured
            || self.used < MIN_PIXELS
            || self.mean_error > MAX_MEAN_ERROR
            || share < MIN_SHARE
        {
            return None;
        }
        let (a, b, clamped) = clamped(1.0 + self.params[0], self.params[1]);
        Some(Refined {
            similarity: Similarity {
                a,
                b,
                tx: self.params[2] / scale_x,
                ty: self.params[3] / scale_y,
            },
            share,
            clamped,
        })
    }

    fn keep_simplest_model(&mut self, frames: &Frames) {
        let full = self.params;
        let full_error = self.error(frames);
        let scale = sqrt((1.0 + full[0]) * (1.0 + full[0]) + full[1] * full[1]);
        self.params[1] = full[1] / scale;
        self.params[0] = sqrt(1.0 - self.params[1] * self.params[1]) - 1.0;
        self.solve(frames, Model::Rigid, MODEL_ITERATIONS);
        let rigid = self.params;
        let rigid_error = self.error(frames);
        let (kept, kept_error) = if rigid_error <= full_error * (1.0 + MODEL_GAIN) + MODEL_FLOOR {
            (rigid, rigid_error)
        } else {
            (full, full_error)
        };
        self.params = kept;
        self.params[0] = 0.0;
        self.params[1] = 0.0;
        self.solve(frames, Model::Shift, MODEL_ITERATIONS);
        if self.error(frames) > kept_error * (1.0 + MODEL_GAIN) + MODEL_FLOOR {
            self.params = kept;
        }
    }

    fn solve(&mut self, frames: &Frames, model: Model, iterations: usize) -> bool {
        self.huber = INITIAL_HUBER;
        for iteration in 0..iterations {
            let pass = if iteration == 0 {
                Pass::Hessian
            } else {
                Pass::Gradient
            };
            if !self.iterate(frames, model, pass) {
                return false;
            }
            if self.step[0].abs() < MIN_STEP_LINEAR
                && self.step[1].abs() < MIN_STEP_LINEAR
                && self.step[2].abs() < MIN_STEP_PIXELS
                && self.step[3].abs() < MIN_STEP_PIXELS
            {
                break;
            }
        }
        true
    }

    fn error(&mut self, frames: &Frames) -> f64 {
        self.accumulate(frames, Pass::Error);
        if self.used == 0 {
            f64::MAX
        } else {
            self.mean_error
        }
    }

    fn iterate(&mut self, frames: &Frames, model: Model, pass: Pass) -> bool {
        self.accumulate(frames, pass);
        if self.used < MIN_PIXELS {
            return false;
        }
        let mut at = 0;
        for row in 0..PARAMS {
            for column in row..PARAMS {
                self.normal[row * PARAMS + column] = self.hessian[at];
                self.normal[column * PARAMS + row] = self.hessian[at];
                at += 1;
            }
        }
        if model != Model::Similarity {
            self.fix(0);
        }
        if model == Model::Shift {
            self.fix(1);
        }
        for index in 0..PARAMS {
            self.normal[index * PARAMS + index] *= 1.0 + DAMPING;
        }
        if !self.solve_linear() {
            return false;
        }
        for index in 0..PARAMS {
            self.params[index] += self.step[index];
        }
        if model == Model::Rigid {
            self.params[0] = sqrt((1.0 - self.params[1] * self.params[1]).max(0.0)) - 1.0;
        }
        true
    }

    fn fix(&mut self, index: usize) {
        for other in 0..PARAMS {
            self.normal[index * PARAMS + other] = 0.0;
            self.normal[other * PARAMS + index] = 0.0;
        }
        self.normal[index * PARAMS + index] = 1.0;
        self.rhs[index] = 0.0;
    }

    fn sample(&mut self, frames: &Frames) {
        let previous = &frames.previous[self.level];
        let image = &previous.image;
        let tone = frames.tones[0];
        let (width, height) = (previous.width, previous.height);
        let center_x = (width as f32 - 1.0) / 2.0;
        let center_y = (height as f32 - 1.0) / 2.0;
        let half = 0.5 * tone.scale;
        self.samples.clear();
        self.sampled = 0;
        for y in 1..height.saturating_sub(1) {
            let ry = y as f32 - center_y;
            let border_y = ry.abs() / center_y;
            for x in 1..width - 1 {
                let index = y * width + x;
                let gx = half * (image[index + 1] - image[index - 1]);
                let gy = half * (image[index + width] - image[index - width]);
                self.sampled += 1;
                if gx * gx + gy * gy < MIN_GRADIENT {
                    continue;
                }
                let rx = x as f32 - center_x;
                self.samples.push(Sample {
                    rx,
                    ry,
                    value: tone.scale * image[index] + tone.shift,
                    gx,
                    gy,
                    border: BORDER_BASE + (1.0 - BORDER_BASE) * (rx.abs() / center_x).max(border_y),
                });
            }
        }
    }

    fn accumulate(&mut self, frames: &Frames, pass: Pass) {
        let current = &frames.current[self.level];
        let image = &current.image;
        let tone = frames.tones[1];
        let width = current.width;
        let center_x = (current.width as f64 - 1.0) / 2.0;
        let center_y = (current.height as f64 - 1.0) / 2.0;
        let max_x = current.width as f32 - 1.0;
        let max_y = current.height as f32 - 1.0;
        let p = self.params;
        let (a, b) = ((1.0 + p[0]) as f32, p[1] as f32);
        let (tx, ty) = ((center_x + p[2]) as f32, (center_y + p[3]) as f32);
        let (beta, gain) = (p[4] as f32, (1.0 + p[5]) as f32);
        let threshold = self.huber as f32;
        let mut h = [0.0f64; PACKED];
        let mut r = [0.0f64; PARAMS];
        let mut error_sum = 0.0f64;
        let (mut count, mut inliers) = (0usize, 0usize);
        self.histogram = [0; BINS];
        for sample in &self.samples {
            let wx = a * sample.rx - b * sample.ry + tx;
            let wy = b * sample.rx + a * sample.ry + ty;
            if !(wx >= 0.0 && wy >= 0.0 && wx < max_x && wy < max_y) {
                continue;
            }
            let ix = wx as usize;
            let iy = wy as usize;
            let fx = wx - ix as f32;
            let fy = wy - iy as f32;
            let at = iy * width + ix;
            let top = image[at] + fx * (image[at + 1] - image[at]);
            let bottom = image[at + width] + fx * (image[at + width + 1] - image[at + width]);
            let error =
                tone.scale * (top + fy * (bottom - top)) + tone.shift - gain * sample.value - beta;
            let magnitude = error.abs();
            error_sum += magnitude as f64;
            inliers += (magnitude <= INLIER_ERROR) as usize;
            self.histogram[((magnitude * BINS_PER_UNIT) as usize).min(BINS - 1)] += 1;
            count += 1;
            if pass == Pass::Error {
                continue;
            }
            let weight = sample.border
                * if magnitude <= threshold {
                    1.0
                } else {
                    threshold / magnitude
                };
            let (gx, gy) = (gain * sample.gx, gain * sample.gy);
            let j = [
                gx * sample.rx + gy * sample.ry,
                gy * sample.rx - gx * sample.ry,
                gx,
                gy,
                -1.0,
                -sample.value,
            ];
            let we = (weight * error) as f64;
            for (sum, value) in r.iter_mut().zip(j) {
                *sum -= we * value as f64;
            }
            if pass == Pass::Hessian {
                let mut at = 0;
                for row in 0..PARAMS {
                    let wj = (weight * j[row]) as f64;
                    for value in &j[row..] {
                        h[at] += wj * *value as f64;
                        at += 1;
                    }
                }
            }
        }
        self.used = count;
        self.inliers = inliers;
        self.mean_error = if count == 0 {
            INITIAL_HUBER
        } else {
            error_sum / count as f64
        };
        self.huber = MIN_HUBER.max(HUBER_PER_MAD * self.median_error(count));
        if pass == Pass::Hessian {
            self.hessian = h;
        }
        self.rhs = r;
    }

    fn median_error(&self, count: usize) -> f64 {
        let half = (count as u32).div_ceil(2);
        let mut seen = 0;
        for (bin, hits) in self.histogram.iter().enumerate() {
            seen += hits;
            if seen >= half {
                return (bin as f64 + 0.5) / BINS_PER_UNIT as f64;
            }
        }
        BINS as f64 / BINS_PER_UNIT as f64
    }

    fn solve_linear(&mut self) -> bool {
        let n = &mut self.normal;
        for column in 0..PARAMS {
            let pivot = n[column * PARAMS + column];
            if pivot.is_nan() || pivot <= MIN_PIVOT {
                return false;
            }
            let inverse = 1.0 / sqrt(pivot);
            for row in column..PARAMS {
                n[row * PARAMS + column] *= inverse;
            }
            for next in column + 1..PARAMS {
                let factor = n[next * PARAMS + column];
                for row in next..PARAMS {
                    n[row * PARAMS + next] -= n[row * PARAMS + column] * factor;
                }
            }
        }
        for row in 0..PARAMS {
            let sum = (0..row).fold(self.rhs[row], |sum, column| {
                sum - n[row * PARAMS + column] * self.step[column]
            });
            self.step[row] = sum / n[row * PARAMS + row];
        }
        for row in (0..PARAMS).rev() {
            let sum = (row + 1..PARAMS).fold(self.step[row], |sum, column| {
                sum - n[column * PARAMS + row] * self.step[column]
            });
            self.step[row] = sum / n[row * PARAMS + row];
        }
        self.step.iter().all(|value| value.is_finite())
    }
}

fn clamped(a: f64, b: f64) -> (f64, f64, bool) {
    let scale = sqrt(a * a + b * b);
    let sine = b / scale;
    let turn = sine.clamp(-MAX_TURN, MAX_TURN);
    let zoom = scale.clamp(1.0 - MAX_ZOOM, 1.0 + MAX_ZOOM);
    if turn == sine && zoom == scale {
        return (a, b, false);
    }
    (zoom * sqrt(1.0 - turn * turn), zoom * turn, true)
}
