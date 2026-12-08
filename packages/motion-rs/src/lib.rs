#![cfg_attr(all(target_os = "android", not(test)), no_std)]

extern crate alloc;

use alloc::vec::Vec;

#[cfg(target_os = "android")]
mod android;
mod features;
#[cfg(any(target_arch = "wasm32", test))]
mod luma;
mod math;
mod refine;
mod simd;
mod similarity;
mod template;
mod track;
#[cfg(target_arch = "wasm32")]
mod wasm;

use features::{fill_pyramid, pick_features};
use refine::{Frames, Refined, Refiner};
use similarity::{fit_similarity, Similarity};
use template::{tone_of, Tone};
use track::{track, Window, AREA, PADDED};

const LEVELS: usize = 4;
const CELL: usize = 12;
const MAX_ROUND_TRIP_PX: f64 = 0.5;
const MIN_SURVIVAL: f64 = 0.2;
const MIN_CUT_FEATURES: usize = 16;
const BORDER_SHARE: f64 = 1.0 / 6.0;
const BORDER_WEIGHT: f32 = 2.0;
const MIN_DIRECT_SHARE: f64 = 0.8;

pub(crate) struct Level {
    pub(crate) width: usize,
    pub(crate) height: usize,
    pub(crate) image: Vec<f32>,
}

pub struct Estimator {
    pub(crate) width: usize,
    pub(crate) height: usize,
    pub(crate) pyramids: [Vec<Level>; 2],
    pub(crate) latest: usize,
    pub(crate) primed: bool,
    pub(crate) corner_level: usize,
    pub(crate) cell: usize,
    pub(crate) from: Vec<f32>,
    pub(crate) to: Vec<f32>,
    pub(crate) scores: Vec<f32>,
    pub(crate) weights: Vec<f32>,
    pub(crate) ranked: Vec<f32>,
    pub(crate) xx: Vec<f64>,
    pub(crate) yy: Vec<f64>,
    pub(crate) xy: Vec<f64>,
    pub(crate) window: Window,
    pub(crate) tones: [Tone; 2],
    pub(crate) refiner: Refiner,
    pub(crate) similarity: Similarity,
    pub(crate) prior: Similarity,
    #[cfg(target_arch = "wasm32")]
    pub(crate) bytes: Vec<u8>,
    #[cfg(target_arch = "wasm32")]
    pub(crate) sums: Vec<u16>,
    pub(crate) result: [f64; 6],
}

impl Estimator {
    pub(crate) fn new(width: usize, height: usize) -> Estimator {
        let shortest = width.min(height);
        let levels = if shortest < PADDED {
            1
        } else {
            let mut k = 0;
            while PADDED << (k + 1) <= shortest {
                k += 1;
            }
            (k + 1).min(LEVELS)
        };
        let corner_level = 1.min(levels - 1);
        let pyramid = || -> Vec<Level> {
            (0..levels)
                .map(|level| {
                    let w = (width >> level).max(1);
                    let h = (height >> level).max(1);
                    Level {
                        width: w,
                        height: h,
                        image: alloc::vec![0.0; w * h],
                    }
                })
                .collect()
        };
        let pyramids = [pyramid(), pyramid()];
        let refiner = Refiner::new(&pyramids[0]);
        let corners = &pyramids[0][corner_level];
        let cell = CELL >> corner_level;
        let capacity = (corners.width / cell).max(1) * (corners.height / cell).max(1);
        let table = (corners.width + 1) * (corners.height + 1);
        Estimator {
            width,
            height,
            pyramids,
            latest: 1,
            primed: false,
            corner_level,
            cell,
            from: alloc::vec![0.0; capacity * 2],
            to: alloc::vec![0.0; capacity * 2],
            scores: alloc::vec![0.0; capacity],
            weights: alloc::vec![0.0; capacity],
            ranked: alloc::vec![0.0; capacity],
            xx: alloc::vec![0.0; table],
            yy: alloc::vec![0.0; table],
            xy: alloc::vec![0.0; table],
            window: Window {
                template: [0.0; AREA],
                gx: [0.0; AREA],
                gy: [0.0; AREA],
                patch: [0.0; PADDED * PADDED],
                x: 0.0,
                y: 0.0,
            },
            tones: [Tone::NEUTRAL; 2],
            refiner,
            similarity: Similarity::IDENTITY,
            prior: Similarity::IDENTITY,
            #[cfg(target_arch = "wasm32")]
            bytes: Vec::new(),
            #[cfg(target_arch = "wasm32")]
            sums: Vec::new(),
            result: [0.0; 6],
        }
    }

    fn finish(&mut self, motion: Option<(f64, f64)>, confidence: f64, cut: bool) {
        let s = self.similarity;
        self.result = match motion {
            Some((dx, dy)) => [s.a, s.b, dx, dy, confidence, 0.0],
            None => [1.0, 0.0, 0.0, 0.0, confidence, if cut { 1.0 } else { 0.0 }],
        };
    }

    pub(crate) fn estimate(&mut self) {
        fill_pyramid(&mut self.pyramids[self.latest]);
        self.tones[self.latest] = tone_of(&self.pyramids[self.latest][0].image);
        if !self.primed {
            self.primed = true;
            return self.finish(None, 1.0, false);
        }
        let earlier = self.latest ^ 1;
        let (width, height) = (self.width as f64, self.height as f64);
        self.refiner.begin();
        let frames = Frames {
            previous: &self.pyramids[earlier],
            current: &self.pyramids[self.latest],
            tones: [self.tones[earlier], self.tones[self.latest]],
        };
        if let Some(refined) = self.refiner.direct(&frames) {
            if !refined.clamped && refined.share >= MIN_DIRECT_SHARE {
                return self.accept(refined);
            }
        }
        let candidates = pick_features(
            &self.pyramids[earlier][self.corner_level],
            self.cell,
            [&mut self.xx, &mut self.yy, &mut self.xy],
            &mut self.from,
            &mut self.scores,
            &mut self.ranked,
        );
        let corner_scale = (1usize << self.corner_level) as f64;
        let cx = (width - 1.0) / 2.0;
        let cy = (height - 1.0) / 2.0;
        let border_x = BORDER_SHARE * width;
        let border_y = BORDER_SHARE * height;
        let (a, b) = if earlier == 0 {
            let (first, second) = self.pyramids.split_at(1);
            (&first[0], &second[0])
        } else {
            let (first, second) = self.pyramids.split_at(1);
            (&second[0], &first[0])
        };
        let window = &mut self.window;
        let mut count = 0;
        for index in 0..candidates {
            let x = (self.from[2 * index] as f64 + 0.5) * corner_scale - 0.5;
            let y = (self.from[2 * index + 1] as f64 + 0.5) * corner_scale - 0.5;
            if !track(a, b, x, y, width, height, window) {
                continue;
            }
            let (tx, ty) = (window.x, window.y);
            if !track(b, a, tx, ty, width, height, window) {
                continue;
            }
            let (rx, ry) = (window.x - x, window.y - y);
            if rx * rx + ry * ry > MAX_ROUND_TRIP_PX * MAX_ROUND_TRIP_PX {
                continue;
            }
            self.from[2 * count] = (x - cx) as f32;
            self.from[2 * count + 1] = (y - cy) as f32;
            self.to[2 * count] = (tx - cx) as f32;
            self.to[2 * count + 1] = (ty - cy) as f32;
            self.weights[count] = if x < border_x
                || y < border_y
                || x > width - 1.0 - border_x
                || y > height - 1.0 - border_y
            {
                BORDER_WEIGHT
            } else {
                1.0
            };
            count += 1;
        }
        let survival = if candidates == 0 {
            0.0
        } else {
            count as f64 / candidates as f64
        };
        let share = if survival < MIN_SURVIVAL {
            0.0
        } else {
            fit_similarity(
                &self.from,
                &self.to,
                &self.weights,
                count,
                Some(&self.prior),
                &mut self.similarity,
            )
        };
        if share == 0.0 {
            return self.finish(
                None,
                0.0,
                candidates >= MIN_CUT_FEATURES && survival < MIN_SURVIVAL,
            );
        }
        match self.refiner.refine(&frames, &self.similarity) {
            Some(refined) => self.accept(refined),
            None => {
                self.similarity.a = 1.0;
                self.similarity.b = 0.0;
                self.settle(0.5 + 0.5 * share.min(survival));
            }
        }
    }

    fn accept(&mut self, refined: Refined) {
        self.similarity = refined.similarity;
        self.settle(if refined.clamped {
            0.5
        } else {
            0.5 + 0.5 * refined.share
        });
    }

    fn settle(&mut self, confidence: f64) {
        self.prior = self.similarity;
        self.finish(
            Some((
                self.similarity.tx / self.width as f64,
                self.similarity.ty / self.height as f64,
            )),
            confidence,
            false,
        );
    }
}
