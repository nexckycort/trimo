#![allow(clippy::missing_safety_doc)]

use core::arch::wasm32::*;

mod features;
mod similarity;
mod track;

use features::{fill_pyramid, pick_features};
use similarity::{fit_similarity, Similarity};
use track::{track, Window, AREA, PADDED};

const LEVELS: usize = 4;
const CELL: usize = 12;
const MAX_ROUND_TRIP_PX: f64 = 0.5;
const MIN_SURVIVAL: f64 = 0.2;
const MIN_CUT_FEATURES: usize = 16;
const BORDER_SHARE: f64 = 1.0 / 6.0;
const BORDER_WEIGHT: f32 = 2.0;

pub(crate) struct Level {
    pub(crate) width: usize,
    pub(crate) height: usize,
    pub(crate) image: Vec<f32>,
}

pub struct Estimator {
    width: usize,
    height: usize,
    pyramids: [Vec<Level>; 2],
    latest: usize,
    primed: bool,
    corner_level: usize,
    cell: usize,
    from: Vec<f32>,
    to: Vec<f32>,
    scores: Vec<f32>,
    weights: Vec<f32>,
    ranked: Vec<f32>,
    xx: Vec<f64>,
    yy: Vec<f64>,
    xy: Vec<f64>,
    window: Window,
    similarity: Similarity,
    prior: Similarity,
    bytes: Vec<u8>,
    sums: Vec<u16>,
    result: [f64; 6],
}

#[no_mangle]
pub extern "C" fn motion_create(width: usize, height: usize) -> *mut Estimator {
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
                    image: vec![0.0; w * h],
                }
            })
            .collect()
    };
    let pyramids = [pyramid(), pyramid()];
    let corners = &pyramids[0][corner_level];
    let cell = CELL >> corner_level;
    let capacity = (corners.width / cell).max(1) * (corners.height / cell).max(1);
    let table = (corners.width + 1) * (corners.height + 1);
    Box::into_raw(Box::new(Estimator {
        width,
        height,
        pyramids,
        latest: 1,
        primed: false,
        corner_level,
        cell,
        from: vec![0.0; capacity * 2],
        to: vec![0.0; capacity * 2],
        scores: vec![0.0; capacity],
        weights: vec![0.0; capacity],
        ranked: vec![0.0; capacity],
        xx: vec![0.0; table],
        yy: vec![0.0; table],
        xy: vec![0.0; table],
        window: Window {
            template: [0.0; AREA],
            gx: [0.0; AREA],
            gy: [0.0; AREA],
            patch: [0.0; PADDED * PADDED],
            x: 0.0,
            y: 0.0,
        },
        similarity: Similarity::IDENTITY,
        prior: Similarity::IDENTITY,
        bytes: Vec::new(),
        sums: Vec::new(),
        result: [0.0; 6],
    }))
}

#[no_mangle]
pub unsafe extern "C" fn motion_bytes(estimator: *mut Estimator, size: usize) -> *mut u8 {
    let estimator = &mut *estimator;
    if estimator.bytes.len() < size {
        estimator.bytes = vec![0; size];
    }
    estimator.bytes.as_mut_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn motion_swap(estimator: *mut Estimator) -> *mut f32 {
    let estimator = &mut *estimator;
    estimator.latest ^= 1;
    estimator.pyramids[estimator.latest][0].image.as_mut_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn motion_plane_luma(
    estimator: *mut Estimator,
    offset: usize,
    stride: usize,
    factor: usize,
) {
    let estimator = &mut *estimator;
    let width = estimator.width;
    let span = width * factor;
    let share = 1.0 / (factor * factor) as f64;
    if estimator.sums.len() < span + 16 {
        estimator.sums = vec![0; span + 16];
    }
    let bytes = estimator.bytes.as_ptr();
    let sums = estimator.sums.as_mut_ptr();
    let luma = &mut estimator.pyramids[estimator.latest][0].image;
    for (row, line) in luma.chunks_exact_mut(width).enumerate() {
        let top = offset + row * factor * stride;
        core::ptr::write_bytes(sums, 0, span);
        for j in 0..factor {
            let source = bytes.add(top + j * stride);
            let mut i = 0;
            while i + 16 <= span {
                let v = v128_load(source.add(i) as *const v128);
                let low = sums.add(i) as *mut v128;
                let high = sums.add(i + 8) as *mut v128;
                v128_store(low, i16x8_add(v128_load(low), u16x8_extend_low_u8x16(v)));
                v128_store(high, i16x8_add(v128_load(high), u16x8_extend_high_u8x16(v)));
                i += 16;
            }
            while i < span {
                *sums.add(i) += *source.add(i) as u16;
                i += 1;
            }
        }
        let mut column = 0;
        if factor == 4 {
            let share4 = f32x4_splat(share as f32);
            while column + 4 <= width {
                let pairs =
                    i32x4_extadd_pairwise_u16x8(v128_load(sums.add(4 * column) as *const v128));
                let more =
                    i32x4_extadd_pairwise_u16x8(v128_load(sums.add(4 * column + 8) as *const v128));
                let quads = i32x4_add(
                    i32x4_shuffle::<0, 2, 4, 6>(pairs, more),
                    i32x4_shuffle::<1, 3, 5, 7>(pairs, more),
                );
                v128_store(
                    line.as_mut_ptr().add(column) as *mut v128,
                    f32x4_mul(f32x4_convert_i32x4(quads), share4),
                );
                column += 4;
            }
        }
        for (index, value) in line.iter_mut().enumerate().skip(column) {
            let mut sum = 0u32;
            for i in 0..factor {
                sum += *sums.add(index * factor + i) as u32;
            }
            *value = (sum as f64 * share) as f32;
        }
    }
}

#[no_mangle]
pub unsafe extern "C" fn motion_rgba_luma(estimator: *mut Estimator) {
    let estimator = &mut *estimator;
    let bytes = &estimator.bytes;
    let luma = &mut estimator.pyramids[estimator.latest][0].image;
    for (value, pixel) in luma.iter_mut().zip(bytes.chunks_exact(4)) {
        *value =
            (0.299 * pixel[0] as f64 + 0.587 * pixel[1] as f64 + 0.114 * pixel[2] as f64) as f32;
    }
}

#[no_mangle]
pub unsafe extern "C" fn motion_estimate(estimator: *mut Estimator) -> *const f64 {
    let estimator = &mut *estimator;
    estimator.estimate();
    estimator.result.as_ptr()
}

#[no_mangle]
pub unsafe extern "C" fn motion_fit(
    estimator: *mut Estimator,
    count: usize,
    prior: *const f64,
) -> *const f64 {
    let estimator = &mut *estimator;
    if estimator.from.len() < 2 * count {
        estimator.from = vec![0.0; 2 * count];
        estimator.to = vec![0.0; 2 * count];
        estimator.weights = vec![0.0; count];
    }
    let points = core::slice::from_raw_parts(estimator.bytes.as_ptr() as *const f32, 5 * count);
    estimator.from[..2 * count].copy_from_slice(&points[..2 * count]);
    estimator.to[..2 * count].copy_from_slice(&points[2 * count..4 * count]);
    estimator.weights[..count].copy_from_slice(&points[4 * count..]);
    let prior = prior.as_ref().map(|_| {
        let values = core::slice::from_raw_parts(prior, 4);
        Similarity {
            a: values[0],
            b: values[1],
            tx: values[2],
            ty: values[3],
        }
    });
    let share = fit_similarity(
        &estimator.from,
        &estimator.to,
        &estimator.weights,
        count,
        prior.as_ref(),
        &mut estimator.similarity,
    );
    let s = estimator.similarity;
    estimator.result = [s.a, s.b, s.tx, s.ty, share, 0.0];
    estimator.result.as_ptr()
}

impl Estimator {
    fn finish(&mut self, motion: Option<(f64, f64)>, confidence: f64, cut: bool) {
        let s = self.similarity;
        self.result = match motion {
            Some((dx, dy)) => [s.a, s.b, dx, dy, confidence, 0.0],
            None => [1.0, 0.0, 0.0, 0.0, confidence, if cut { 1.0 } else { 0.0 }],
        };
    }

    fn estimate(&mut self) {
        fill_pyramid(&mut self.pyramids[self.latest]);
        if !self.primed {
            self.primed = true;
            return self.finish(None, 1.0, false);
        }
        let earlier = self.latest ^ 1;
        let candidates = pick_features(
            &self.pyramids[earlier][self.corner_level],
            self.cell,
            [&mut self.xx, &mut self.yy, &mut self.xy],
            &mut self.from,
            &mut self.scores,
            &mut self.ranked,
        );
        let (width, height) = (self.width as f64, self.height as f64);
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
        self.prior = self.similarity;
        let confidence = 0.5 + 0.5 * share.min(survival);
        self.finish(
            Some((self.similarity.tx / width, self.similarity.ty / height)),
            confidence,
            false,
        );
    }
}
