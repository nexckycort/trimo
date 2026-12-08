use crate::math::sqrt;
use crate::similarity::Similarity;
use crate::template::{Pass, Stats, Sums, Template, Tone, PARAMS};
use crate::Level;
use alloc::vec::Vec;

const LEVEL: usize = 1;
const ITERATIONS: usize = 6;
const COARSE_ITERATIONS: usize = 8;
const COARSE_STEP: f64 = 10.0;
const POLISH_ITERATIONS: usize = 3;
const POLISH_REACH: f64 = 1.0;
const POLISH_SHARE: usize = 8;
const MODEL_ITERATIONS: usize = 3;
const MIN_HUBER: f64 = 0.25;
const HUBER_PER_MAD: f64 = 1.345 * 1.4826;
const INITIAL_HUBER: f64 = 4.0;
const DAMPING: f64 = 1e-4;
const MIN_PIVOT: f64 = 1e-9;
const MIN_STEP_LINEAR: f64 = 6e-5;
const MIN_STEP_PIXELS: f64 = 0.005;
const MIN_TEXTURED: f64 = 0.05;
const MIN_PIXELS: usize = 24;
const MAX_MEAN_ERROR: f64 = 40.0;
const MIN_SHARE: f64 = 0.2;
const MODEL_GAIN: f64 = 0.01;
const MODEL_FLOOR: f64 = 0.01;
const MAX_TURN: f64 = 0.05;
const MAX_ZOOM: f64 = 0.05;
const NO_STATS: Stats = Stats {
    used: 0,
    inliers: 0,
    mean_error: f64::MAX,
    median_error: 0.0,
};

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

pub(crate) struct Refiner {
    templates: Vec<Template>,
    filled: Vec<bool>,
    sums: Sums,
    params: [f64; PARAMS],
    normal: [f64; PARAMS * PARAMS],
    step: [f64; PARAMS],
    stats: Stats,
    huber: f64,
    settled: bool,
    model: Model,
}

impl Refiner {
    pub(crate) fn new(pyramid: &[Level]) -> Refiner {
        Refiner {
            templates: pyramid.iter().map(Template::new).collect(),
            model: Model::Similarity,
            filled: alloc::vec![false; pyramid.len()],
            sums: Sums::EMPTY,
            params: [0.0; PARAMS],
            normal: [0.0; PARAMS * PARAMS],
            step: [0.0; PARAMS],
            stats: NO_STATS,
            huber: INITIAL_HUBER,
            settled: false,
        }
    }

    pub(crate) fn begin(&mut self) {
        self.filled.fill(false);
    }

    pub(crate) fn direct(&mut self, frames: &Frames) -> Option<Refined> {
        let top = frames.previous.len() - 1;
        let fine = LEVEL.min(top);
        self.params = [0.0; PARAMS];
        for level in (fine + 1..=top).rev() {
            let model = if level == top {
                Model::Shift
            } else {
                Model::Similarity
            };
            if !self.solve(
                frames,
                level,
                model,
                COARSE_ITERATIONS,
                COARSE_STEP,
                INITIAL_HUBER,
            ) {
                return None;
            }
            let below = &frames.previous[level - 1];
            let here = &frames.previous[level];
            self.params[2] *= below.width as f64 / here.width as f64;
            self.params[3] *= below.height as f64 / here.height as f64;
            self.params[4] = 0.0;
            self.params[5] = 0.0;
        }
        self.finish(frames, fine)
    }

    pub(crate) fn refine(&mut self, frames: &Frames, start: &Similarity) -> Option<Refined> {
        let fine = LEVEL.min(frames.previous.len() - 1);
        self.filled[..fine].fill(false);
        let (scale_x, scale_y) = scales(frames, fine);
        self.params = [
            start.a - 1.0,
            start.b,
            start.tx * scale_x,
            start.ty * scale_y,
            0.0,
            0.0,
        ];
        self.finish(frames, fine)
    }

    fn finish(&mut self, frames: &Frames, level: usize) -> Option<Refined> {
        if !self.solve(
            frames,
            level,
            Model::Similarity,
            ITERATIONS,
            1.0,
            INITIAL_HUBER,
        ) || !self.params.iter().all(|value| value.is_finite())
        {
            return None;
        }
        self.keep_simplest_model(frames, level);
        let stats = self.stats;
        let share = if stats.used == 0 {
            0.0
        } else {
            stats.inliers as f64 / stats.used as f64
        };
        let textured = stats.used as f64 >= self.templates[level].candidates as f64 * MIN_TEXTURED;
        if !textured
            || stats.used < MIN_PIXELS
            || stats.mean_error > MAX_MEAN_ERROR
            || share < MIN_SHARE
        {
            return None;
        }
        let level = self.polish(frames, level);
        let (scale_x, scale_y) = scales(frames, level);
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

    fn polish(&mut self, frames: &Frames, level: usize) -> usize {
        if level == 0 {
            return level;
        }
        let kept = self.params;
        let (here, below) = (scales(frames, level), scales(frames, level - 1));
        self.params[2] *= below.0 / here.0;
        self.params[3] *= below.1 / here.1;
        let start = self.params;
        if self.solve(
            frames,
            level - 1,
            self.model,
            POLISH_ITERATIONS,
            1.0,
            MIN_HUBER,
        ) && (self.params[2] - start[2]).abs() <= POLISH_REACH
            && (self.params[3] - start[3]).abs() <= POLISH_REACH
        {
            return level - 1;
        }
        self.params = kept;
        level
    }

    fn keep_simplest_model(&mut self, frames: &Frames, level: usize) {
        let full = self.params;
        let full_error = self.error(frames, level);
        let full_stats = self.stats;
        let scale = sqrt((1.0 + full[0]) * (1.0 + full[0]) + full[1] * full[1]);
        let sine = full[1] / scale;
        let rigid_error = self.model_error(
            frames,
            level,
            Model::Rigid,
            [sqrt(1.0 - sine * sine) - 1.0, sine],
        );
        let (kept, kept_error, kept_stats, kept_model) =
            if rigid_error <= full_error * (1.0 + MODEL_GAIN) + MODEL_FLOOR {
                (self.params, rigid_error, self.stats, Model::Rigid)
            } else {
                (full, full_error, full_stats, Model::Similarity)
            };
        self.model = Model::Shift;
        self.params = kept;
        if self.model_error(frames, level, Model::Shift, [0.0, 0.0])
            > kept_error * (1.0 + MODEL_GAIN) + MODEL_FLOOR
        {
            self.params = kept;
            self.stats = kept_stats;
            self.model = kept_model;
        }
    }

    fn model_error(
        &mut self,
        frames: &Frames,
        level: usize,
        model: Model,
        linear: [f64; 2],
    ) -> f64 {
        self.unpack();
        let moved = [linear[0] - self.params[0], linear[1] - self.params[1]];
        for row in 0..PARAMS {
            self.sums.rhs[row] =
                -(self.normal[row * PARAMS] * moved[0] + self.normal[row * PARAMS + 1] * moved[1]);
        }
        self.params[0] = linear[0];
        self.params[1] = linear[1];
        self.settled = false;
        if !self.advance(model) {
            return f64::MAX;
        }
        for _ in 0..MODEL_ITERATIONS {
            if !self.iterate(frames, level, model, Pass::Gradient) {
                return f64::MAX;
            }
            if self.still(1.0) {
                self.settled = true;
                break;
            }
        }
        self.error(frames, level)
    }

    fn solve(
        &mut self,
        frames: &Frames,
        level: usize,
        model: Model,
        iterations: usize,
        tolerance: f64,
        huber: f64,
    ) -> bool {
        if !self.filled[level] {
            self.filled[level] = true;
            let (finer, coarser) = self.templates.split_at_mut(level + 1);
            let (image, tone) = (&frames.previous[level], frames.tones[0]);
            if level < LEVEL && !coarser.is_empty() {
                finer[level].fill_under(&mut coarser[0], image, tone, POLISH_SHARE);
            } else {
                finer[level].fill(image, tone);
            }
        }
        self.huber = huber;
        self.settled = false;
        for iteration in 0..iterations {
            let pass = if iteration == 0 {
                Pass::Hessian
            } else {
                Pass::Gradient
            };
            if !self.iterate(frames, level, model, pass) {
                return false;
            }
            if self.still(tolerance) {
                self.settled = true;
                break;
            }
        }
        true
    }

    fn still(&self, tolerance: f64) -> bool {
        self.step[0].abs() < MIN_STEP_LINEAR * tolerance
            && self.step[1].abs() < MIN_STEP_LINEAR * tolerance
            && self.step[2].abs() < MIN_STEP_PIXELS * tolerance
            && self.step[3].abs() < MIN_STEP_PIXELS * tolerance
    }

    fn accumulate(&mut self, frames: &Frames, level: usize, pass: Pass) {
        self.stats = self.templates[level].accumulate(
            &frames.current[level],
            frames.tones[1],
            &self.params,
            self.huber,
            pass,
            &mut self.sums,
        );
        self.huber = MIN_HUBER.max(HUBER_PER_MAD * self.stats.median_error);
    }

    fn error(&mut self, frames: &Frames, level: usize) -> f64 {
        if !self.settled {
            self.accumulate(frames, level, Pass::Error);
            self.settled = true;
        }
        self.stats.mean_error
    }

    fn iterate(&mut self, frames: &Frames, level: usize, model: Model, pass: Pass) -> bool {
        self.accumulate(frames, level, pass);
        self.stats.used >= MIN_PIXELS && self.advance(model)
    }

    fn unpack(&mut self) {
        let mut at = 0;
        for row in 0..PARAMS {
            for column in row..PARAMS {
                self.normal[row * PARAMS + column] = self.sums.hessian[at];
                self.normal[column * PARAMS + row] = self.sums.hessian[at];
                at += 1;
            }
        }
    }

    fn advance(&mut self, model: Model) -> bool {
        self.unpack();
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
        self.sums.rhs[index] = 0.0;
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
            let sum = (0..row).fold(self.sums.rhs[row], |sum, column| {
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

fn scales(frames: &Frames, level: usize) -> (f64, f64) {
    let finest = &frames.previous[0];
    let here = &frames.previous[level];
    (
        here.width as f64 / finest.width as f64,
        here.height as f64 / finest.height as f64,
    )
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
