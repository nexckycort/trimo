use crate::math::sqrt;
use crate::simd::F32x4;
use crate::Level;
use alloc::vec::Vec;

pub(crate) const PARAMS: usize = 6;
pub(crate) const PACKED: usize = PARAMS * (PARAMS + 1) / 2;
const MIN_SIDE: usize = 8;
const NORMAL_MEAN: f64 = 128.0;
const NORMAL_DEVIATION: f64 = 48.0;
const MIN_DEVIATION: f64 = 2.0;
const MIN_GRADIENT: f32 = 4.0;
const INLIER_ERROR: f32 = 12.0;
const BORDER_BASE: f32 = 0.5;
const BINS: usize = 128;
const BINS_PER_UNIT: f32 = 16.0;
const NOISE: f32 = 1024.0;
const CUTOFF: f32 = 6.0;
const TONE_BLOCK: usize = 128;
const BLOCK: usize = 64;
const TALLY_EVERY: usize = 4;
const RANK_SHIFT: u32 = 21;
const RANKS: usize = 1 << (31 - RANK_SHIFT);
const FIELDS: usize = 7;
const RECORD: usize = 4 * FIELDS;
const RAMP: [f32; 4] = [0.0, 1.0, 2.0, 3.0];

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
    let (mut sum, mut squares) = (0.0f64, 0.0f64);
    for block in image.chunks(TONE_BLOCK) {
        let mut sums = F32x4::splat(0.0);
        let mut squared = F32x4::splat(0.0);
        let chunks = block.chunks_exact(4);
        for value in chunks.remainder() {
            sum += *value as f64;
            squares += *value as f64 * *value as f64;
        }
        for chunk in chunks {
            let values = unsafe { F32x4::load(chunk.as_ptr()) };
            sums = sums.add(values);
            squared = squared.plus(values, values);
        }
        sum += sums.sum();
        squares += squared.sum();
    }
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
pub(crate) enum Pass {
    Error,
    Gradient,
    Hessian,
}

#[derive(Clone, Copy)]
pub(crate) struct Stats {
    pub(crate) used: usize,
    pub(crate) inliers: usize,
    pub(crate) mean_error: f64,
    pub(crate) median_error: f64,
}

pub(crate) struct Sums {
    pub(crate) hessian: [f64; PACKED],
    pub(crate) rhs: [f64; PARAMS],
}

impl Sums {
    pub(crate) const EMPTY: Sums = Sums {
        hessian: [0.0; PACKED],
        rhs: [0.0; PARAMS],
    };
}

pub(crate) struct Template {
    width: usize,
    height: usize,
    records: Vec<f32>,
    places: Vec<[u16; 2]>,
    energies: Vec<f32>,
    fits: Vec<f32>,
    ranks: Vec<u32>,
    pub(crate) candidates: usize,
}

struct Source {
    image: *const f32,
    width: usize,
    center_x: f32,
    center_y: f32,
    tone: Tone,
}

impl Source {
    #[inline(always)]
    unsafe fn record(&self, x: usize, y: usize) -> ([F32x4; FIELDS], F32x4) {
        let pixel = self.image.add(y * self.width + x);
        let half = F32x4::splat(0.5 * self.tone.scale);
        let dx = half.mul(F32x4::load(pixel.add(1)).sub(F32x4::load(pixel.sub(1))));
        let dy =
            half.mul(F32x4::load(pixel.add(self.width)).sub(F32x4::load(pixel.sub(self.width))));
        let energy = dx.mul(dx).plus(dy, dy);
        let ry = y as f32 - self.center_y;
        let rx = F32x4::splat(x as f32 - self.center_x).add(F32x4::load(RAMP.as_ptr()));
        let inside = rx.abs().at_most(F32x4::splat(self.center_x - 0.5));
        let edge = rx
            .abs()
            .max(F32x4::splat(ry.abs() * self.center_x / self.center_y));
        let border = F32x4::splat(BORDER_BASE)
            .plus(F32x4::splat((1.0 - BORDER_BASE) / self.center_x), edge)
            .mul(F32x4::splat(MIN_GRADIENT).at_most(energy))
            .mul(inside);
        let ry = F32x4::splat(ry);
        let unit = F32x4::splat(1.0).div(energy.add(F32x4::splat(NOISE)).sqrt());
        let (ux, uy) = (dx.mul(unit), dy.mul(unit));
        (
            [
                F32x4::splat(self.tone.scale)
                    .mul(F32x4::load(pixel))
                    .add(F32x4::splat(self.tone.shift)),
                ux,
                uy,
                ux.mul(rx).plus(uy, ry),
                uy.mul(rx).minus(ux, ry),
                border,
                unit,
            ],
            energy.mul(border),
        )
    }
}

impl Template {
    pub(crate) fn new(level: &Level) -> Template {
        let chunks = level.width / 4 * level.height;
        Template {
            width: level.width,
            height: level.height,
            records: Vec::with_capacity(chunks * RECORD),
            places: Vec::with_capacity(chunks),
            energies: Vec::with_capacity(chunks),
            fits: alloc::vec![0.0; 4 * chunks],
            ranks: alloc::vec![0; RANKS],
            candidates: level.width.saturating_sub(2) * level.height.saturating_sub(2),
        }
    }

    fn source(&mut self, level: &Level, tone: Tone) -> Option<Source> {
        self.records.clear();
        self.places.clear();
        self.energies.clear();
        if self.width < MIN_SIDE || self.height < MIN_SIDE {
            return None;
        }
        Some(Source {
            image: level.image.as_ptr(),
            width: self.width,
            center_x: (self.width as f32 - 1.0) / 2.0,
            center_y: (self.height as f32 - 1.0) / 2.0,
            tone,
        })
    }

    #[inline(always)]
    fn push(&mut self, source: &Source, x: usize, y: usize) {
        let (fields, energy) = unsafe { source.record(x, y) };
        let energy = energy.lanes();
        let energy = energy[0] + energy[1] + energy[2] + energy[3];
        if energy <= 0.0 {
            return;
        }
        let at = self.records.len();
        self.records.reserve(RECORD);
        unsafe {
            for (index, field) in fields.iter().enumerate() {
                field.store(self.records.as_mut_ptr().add(at + 4 * index));
            }
            self.records.set_len(at + RECORD);
        }
        self.places.push([x as u16, y as u16]);
        self.energies.push(energy);
    }

    pub(crate) fn fill(&mut self, level: &Level, tone: Tone) {
        let Some(source) = self.source(level, tone) else {
            return;
        };
        let first = (self.width % 4) / 2;
        for y in 1..self.height - 1 {
            for x in (first..self.width - 3).step_by(4) {
                self.push(&source, x, y);
            }
        }
    }

    pub(crate) fn fill_under(
        &mut self,
        coarser: &mut Template,
        level: &Level,
        tone: Tone,
        share: usize,
    ) {
        let Some(source) = self.source(level, tone) else {
            return;
        };
        let rank = |energy: f32| (energy.to_bits() >> RANK_SHIFT) as usize;
        let fitted = |fit: &[f32]| fit[0] + fit[1] + fit[2] + fit[3] == 4.0;
        coarser.ranks.fill(0);
        for (energy, fit) in coarser.energies.iter().zip(coarser.fits.chunks_exact(4)) {
            if fitted(fit) {
                coarser.ranks[rank(*energy)] += 1;
            }
        }
        let budget = (coarser.width / 4 * coarser.height).div_ceil(share);
        let mut least = RANKS;
        let mut kept = 0;
        while least > 0 && (kept == 0 || kept + coarser.ranks[least - 1] as usize <= budget) {
            least -= 1;
            kept += coarser.ranks[least] as usize;
        }
        for ((place, energy), fit) in coarser
            .places
            .iter()
            .zip(&coarser.energies)
            .zip(coarser.fits.chunks_exact(4))
        {
            if rank(*energy) < least || !fitted(fit) {
                continue;
            }
            let (x, y) = (2 * place[0] as usize, 2 * place[1] as usize);
            for (x, y) in [(x, y), (x + 4, y), (x, y + 1), (x + 4, y + 1)] {
                if x + 4 <= self.width && y + 1 < self.height {
                    self.push(&source, x, y);
                }
            }
        }
    }

    pub(crate) fn accumulate(
        &mut self,
        current: &Level,
        tone: Tone,
        params: &[f64; PARAMS],
        huber: f64,
        pass: Pass,
        sums: &mut Sums,
    ) -> Stats {
        let (width, height) = (self.width, self.height);
        let mut hessian = [0.0f64; PACKED];
        let mut rhs = [0.0f64; PARAMS];
        let (mut error_sum, mut count, mut inliers) = (0.0f64, 0.0f64, 0.0f64);
        let mut histogram = [0u32; BINS];
        let mut tallied = 0u32;
        let image = current.image.as_ptr();
        let center_x = (width as f32 - 1.0) / 2.0;
        let center_y = (height as f32 - 1.0) / 2.0;
        let (a, b) = ((1.0 + params[0]) as f32, params[1] as f32);
        let (tx, ty) = (center_x + params[2] as f32, center_y + params[3] as f32);
        let offset = F32x4::splat(params[4] as f32 - tone.shift);
        let gain = F32x4::splat((1.0 + params[5]) as f32);
        let scale = F32x4::splat(tone.scale);
        let threshold = F32x4::splat(huber as f32);
        let cutoff = F32x4::splat(CUTOFF * huber as f32);
        let inlier = F32x4::splat(INLIER_ERROR);
        let zero = F32x4::splat(0.0);
        let one = F32x4::splat(1.0);
        let two = F32x4::splat(2.0);
        let ramp = unsafe { F32x4::load(RAMP.as_ptr()) };
        let ramp_x = ramp.mul(F32x4::splat(a - 1.0));
        let ramp_y = ramp.mul(F32x4::splat(b));
        let max_x = width.saturating_sub(4) as f32;
        let max_y = height.saturating_sub(1) as f32;
        for (block, places) in self.places.chunks(BLOCK).enumerate() {
            let mut h = [zero; PACKED];
            let mut r = [zero; PARAMS];
            let (mut errors, mut counts, mut inside) = (zero, zero, zero);
            for (index, place) in places.iter().enumerate() {
                let record = unsafe { self.records.as_ptr().add((block * BLOCK + index) * RECORD) };
                let first = place[0] as f32 - center_x;
                let ry = place[1] as f32 - center_y;
                let start_x = a * first - b * ry + tx;
                let start_y = b * first + a * ry + ty;
                let anchor_x = start_x + 1.5 * (a - 1.0);
                let anchor_y = start_y + 1.5 * b;
                let fit = unsafe { self.fits.as_mut_ptr().add((block * BLOCK + index) * 4) };
                if !(anchor_x >= 0.0 && anchor_y >= 0.0 && anchor_x < max_x && anchor_y < max_y) {
                    unsafe { zero.store(fit) };
                    continue;
                }
                let (ix, iy) = (anchor_x as usize, anchor_y as usize);
                let fx = F32x4::splat(start_x - ix as f32).add(ramp_x);
                let fy = F32x4::splat(start_y - iy as f32).add(ramp_y);
                let (p00, p10, p01, p11, value, border, unit) = unsafe {
                    let pixel = image.add(iy * width + ix);
                    (
                        F32x4::load(pixel),
                        F32x4::load(pixel.add(1)),
                        F32x4::load(pixel.add(width)),
                        F32x4::load(pixel.add(width + 1)),
                        F32x4::load(record),
                        F32x4::load(record.add(20)),
                        F32x4::load(record.add(24)),
                    )
                };
                let top = p00.plus(fx, p10.sub(p00));
                let bottom = p01.plus(fx, p11.sub(p01));
                let warped = top.plus(fy, bottom.sub(top));
                let valid = border.mul(two).min(one);
                let error = scale.mul(warped).minus(gain, value).sub(offset).mul(valid);
                let magnitude = error.abs();
                let error = error.mul(unit);
                let kept = error.abs().at_most(cutoff);
                unsafe { one.sub(valid).add(kept.mul(valid)).store(fit) };
                errors = errors.add(magnitude);
                counts = counts.add(valid);
                inside = inside.add(valid.mul(magnitude.at_most(inlier)));
                if index % TALLY_EVERY == 0 {
                    let lane = (index / TALLY_EVERY) & 3;
                    if valid.lanes()[lane] != 0.0 {
                        let bin = (error.abs().lanes()[lane] * BINS_PER_UNIT) as usize;
                        histogram[bin.min(BINS - 1)] += 1;
                        tallied += 1;
                    }
                }
                if pass == Pass::Error {
                    continue;
                }
                let (gx, gy, zoom, turn) = unsafe {
                    (
                        F32x4::load(record.add(4)),
                        F32x4::load(record.add(8)),
                        F32x4::load(record.add(12)),
                        F32x4::load(record.add(16)),
                    )
                };
                let border = border.mul(kept);
                let pull = border.mul(error.min(threshold).max(zero.sub(threshold)));
                let lit = pull.mul(unit);
                r[0] = r[0].minus(pull, zoom);
                r[1] = r[1].minus(pull, turn);
                r[2] = r[2].minus(pull, gx);
                r[3] = r[3].minus(pull, gy);
                r[4] = r[4].add(lit);
                r[5] = r[5].plus(lit, value);
                if pass == Pass::Hessian {
                    let weight = border.mul(threshold.div(error.abs().max(threshold)));
                    let j = [
                        zoom,
                        turn,
                        gx,
                        gy,
                        zero.sub(unit),
                        zero.sub(value.mul(unit)),
                    ];
                    let mut packed = 0;
                    for row in 0..PARAMS {
                        let wj = weight.mul(j[row]);
                        for other in &j[row..] {
                            h[packed] = h[packed].plus(wj, *other);
                            packed += 1;
                        }
                    }
                }
            }
            error_sum += errors.sum();
            count += counts.sum();
            inliers += inside.sum();
            for index in 0..PARAMS {
                rhs[index] += r[index].sum();
            }
            if pass == Pass::Hessian {
                for index in 0..PACKED {
                    hessian[index] += h[index].sum();
                }
            }
        }
        if pass == Pass::Hessian {
            sums.hessian = hessian;
        }
        sums.rhs = rhs;
        Stats {
            used: count as usize,
            inliers: inliers as usize,
            mean_error: if count == 0.0 {
                f64::MAX
            } else {
                error_sum / count
            },
            median_error: median_error(&histogram, tallied),
        }
    }
}

fn median_error(histogram: &[u32; BINS], tallied: u32) -> f64 {
    let half = tallied.div_ceil(2);
    let mut seen = 0;
    for (bin, hits) in histogram.iter().enumerate() {
        seen += hits;
        if seen >= half {
            return (bin as f64 + 0.5) / BINS_PER_UNIT as f64;
        }
    }
    BINS as f64 / BINS_PER_UNIT as f64
}
