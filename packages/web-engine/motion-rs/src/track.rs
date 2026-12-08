use core::arch::wasm32::*;

use crate::Level;

pub(crate) const RADIUS: isize = 4;
pub(crate) const SIDE: usize = 9;
pub(crate) const AREA: usize = SIDE * SIDE;
pub(crate) const PADDED: usize = SIDE + 2;
const ITERATIONS: usize = 12;
const CONVERGED: f64 = 1e-4;

pub(crate) struct Window {
    pub(crate) template: [f32; AREA],
    pub(crate) gx: [f32; AREA],
    pub(crate) gy: [f32; AREA],
    pub(crate) patch: [f32; PADDED * PADDED],
    pub(crate) x: f64,
    pub(crate) y: f64,
}

pub(crate) fn track(
    a: &[Level],
    b: &[Level],
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    window: &mut Window,
) -> bool {
    let mut dx = 0.0;
    let mut dy = 0.0;
    for level in (0..a.len()).rev() {
        let scale = (1usize << level) as f64;
        if !track_level(
            &a[level],
            &b[level],
            (x + 0.5) / scale - 0.5,
            (y + 0.5) / scale - 0.5,
            2.0 * dx,
            2.0 * dy,
            window,
        ) {
            return false;
        }
        dx = window.x;
        dy = window.y;
    }
    window.x = x + dx;
    window.y = y + dy;
    window.x >= 0.0 && window.x <= width - 1.0 && window.y >= 0.0 && window.y <= height - 1.0
}

fn read_patch(level: &Level, x: f64, y: f64, reach: isize, out: &mut [f32]) {
    let (w, h) = (level.width as isize, level.height as isize);
    let image = &level.image;
    let side = 2 * reach + 1;
    let x0 = x.floor();
    let y0 = y.floor();
    let fx = x - x0;
    let fy = y - y0;
    let (x0, y0) = (x0 as isize, y0 as isize);
    let w00 = (1.0 - fx) * (1.0 - fy);
    let w10 = fx * (1.0 - fy);
    let w01 = (1.0 - fx) * fy;
    let w11 = fx * fy;
    let inside = x0 - reach >= 0 && y0 - reach >= 0 && x0 + reach + 1 < w && y0 + reach + 1 < h;
    for j in 0..side {
        for i in 0..side {
            let px = x0 + i - reach;
            let py = y0 + j - reach;
            let target = (j * side + i) as usize;
            if inside {
                let at = (py * w + px) as usize;
                out[target] = (w00 * image[at] as f64
                    + w10 * image[at + 1] as f64
                    + w01 * image[at + w as usize] as f64
                    + w11 * image[at + w as usize + 1] as f64) as f32;
                continue;
            }
            let left = px.max(0).min(w - 1);
            let right = (px + 1).max(0).min(w - 1);
            let top = py.max(0).min(h - 1) * w;
            let bottom = (py + 1).max(0).min(h - 1) * w;
            out[target] = (w00 * image[(top + left) as usize] as f64
                + w10 * image[(top + right) as usize] as f64
                + w01 * image[(bottom + left) as usize] as f64
                + w11 * image[(bottom + right) as usize] as f64) as f32;
        }
    }
}

#[inline(always)]
unsafe fn interpolate(row: *const f32, below: *const f32, weights: [v128; 4]) -> v128 {
    f32x4_add(
        f32x4_add(
            f32x4_mul(weights[0], v128_load(row as *const v128)),
            f32x4_mul(weights[1], v128_load(row.add(1) as *const v128)),
        ),
        f32x4_add(
            f32x4_mul(weights[2], v128_load(below as *const v128)),
            f32x4_mul(weights[3], v128_load(below.add(1) as *const v128)),
        ),
    )
}

fn read_window(level: &Level, x: f64, y: f64, out: &mut [f32; PADDED * PADDED]) {
    let (w, h) = (level.width as isize, level.height as isize);
    let x0 = x.floor();
    let y0 = y.floor();
    let (fx, fy) = (x - x0, y - y0);
    let (x0, y0) = (x0 as isize, y0 as isize);
    let inside = x0 - RADIUS >= 0 && y0 - RADIUS >= 0 && x0 + RADIUS + 1 < w && y0 + RADIUS + 1 < h;
    if !inside {
        return read_patch(level, x, y, RADIUS, out);
    }
    let scalars = [
        ((1.0 - fx) * (1.0 - fy)) as f32,
        (fx * (1.0 - fy)) as f32,
        ((1.0 - fx) * fy) as f32,
        (fx * fy) as f32,
    ];
    let weights = scalars.map(|scalar| f32x4_splat(scalar));
    let w = w as usize;
    let image = level.image.as_ptr();
    let out = out.as_mut_ptr();
    for j in 0..SIDE {
        unsafe {
            let row = image.add((y0 - RADIUS) as usize * w + j * w + (x0 - RADIUS) as usize);
            let below = row.add(w);
            let target = out.add(j * SIDE);
            v128_store(target as *mut v128, interpolate(row, below, weights));
            v128_store(
                target.add(4) as *mut v128,
                interpolate(row.add(4), below.add(4), weights),
            );
            *target.add(8) = scalars[0] * *row.add(8)
                + scalars[1] * *row.add(9)
                + scalars[2] * *below.add(8)
                + scalars[3] * *below.add(9);
        }
    }
}

#[inline(always)]
fn horizontal(v: v128) -> f64 {
    f32x4_extract_lane::<0>(v) as f64
        + f32x4_extract_lane::<1>(v) as f64
        + f32x4_extract_lane::<2>(v) as f64
        + f32x4_extract_lane::<3>(v) as f64
}

fn track_level(
    a: &Level,
    b: &Level,
    x: f64,
    y: f64,
    start_x: f64,
    start_y: f64,
    window: &mut Window,
) -> bool {
    read_template(a, x, y, &mut window.patch);
    let (template_sum, gxx, gyy, gxy) = unsafe { gradients(window) };
    let determinant = gxx * gyy - gxy * gxy;
    if gxx + gyy == 0.0 || determinant < 1e-6 * (gxx + gyy) * (gxx + gyy) {
        return false;
    }
    let template_mean = template_sum / AREA as f64;
    let mut template_spread = 0.0;
    for value in window.template.iter_mut() {
        let centered = *value as f64 - template_mean;
        *value = centered as f32;
        template_spread += centered * centered;
    }
    let mut dx = start_x;
    let mut dy = start_y;
    let limit_x = a.width as f64 - 1.0 + RADIUS as f64;
    let limit_y = a.height as f64 - 1.0 + RADIUS as f64;
    for _ in 0..ITERATIONS {
        read_window(b, x + dx, y + dy, &mut window.patch);
        let Some((bx, by)) = (unsafe { residual(window, template_spread) }) else {
            return false;
        };
        let step_x = (gyy * bx - gxy * by) / determinant;
        let step_y = (gxx * by - gxy * bx) / determinant;
        dx += step_x;
        dy += step_y;
        if !dx.is_finite()
            || !dy.is_finite()
            || x + dx < -(RADIUS as f64)
            || y + dy < -(RADIUS as f64)
            || x + dx > limit_x
            || y + dy > limit_y
        {
            return false;
        }
        if step_x * step_x + step_y * step_y < CONVERGED {
            break;
        }
    }
    window.x = dx;
    window.y = dy;
    true
}

unsafe fn residual(window: &Window, template_spread: f64) -> Option<(f64, f64)> {
    let patch = window.patch.as_ptr();
    let template = window.template.as_ptr();
    let gx = window.gx.as_ptr();
    let gy = window.gy.as_ptr();
    let chunks = AREA / 4;
    let last = AREA - 1;
    let mut total = f32x4_splat(0.0);
    for chunk in 0..chunks {
        total = f32x4_add(total, v128_load(patch.add(4 * chunk) as *const v128));
    }
    let mean = (horizontal(total) + *patch.add(last) as f64) / AREA as f64;
    let mean4 = f32x4_splat(mean as f32);
    let mut squares = f32x4_splat(0.0);
    for chunk in 0..chunks {
        let centered = f32x4_sub(v128_load(patch.add(4 * chunk) as *const v128), mean4);
        squares = f32x4_add(squares, f32x4_mul(centered, centered));
    }
    let tail = *patch.add(last) as f64 - mean;
    let spread = horizontal(squares) + tail * tail;
    if spread <= 0.0 {
        return None;
    }
    let gain = (template_spread / spread).sqrt();
    let gain4 = f32x4_splat(gain as f32);
    let mut bx = f32x4_splat(0.0);
    let mut by = f32x4_splat(0.0);
    for chunk in 0..chunks {
        let at = 4 * chunk;
        let error = f32x4_sub(
            v128_load(template.add(at) as *const v128),
            f32x4_mul(
                f32x4_sub(v128_load(patch.add(at) as *const v128), mean4),
                gain4,
            ),
        );
        bx = f32x4_add(bx, f32x4_mul(error, v128_load(gx.add(at) as *const v128)));
        by = f32x4_add(by, f32x4_mul(error, v128_load(gy.add(at) as *const v128)));
    }
    let error = *template.add(last) as f64 - tail * gain;
    Some((
        horizontal(bx) + error * *gx.add(last) as f64,
        horizontal(by) + error * *gy.add(last) as f64,
    ))
}

fn read_template(level: &Level, x: f64, y: f64, out: &mut [f32; PADDED * PADDED]) {
    let reach = RADIUS + 1;
    let (w, h) = (level.width as isize, level.height as isize);
    let x0 = x.floor();
    let y0 = y.floor();
    let (fx, fy) = (x - x0, y - y0);
    let (x0, y0) = (x0 as isize, y0 as isize);
    if !(x0 - reach >= 0 && y0 - reach >= 0 && x0 + reach + 1 < w && y0 + reach + 1 < h) {
        return read_patch(level, x, y, reach, out);
    }
    let weights = [
        ((1.0 - fx) * (1.0 - fy)) as f32,
        (fx * (1.0 - fy)) as f32,
        ((1.0 - fx) * fy) as f32,
        (fx * fy) as f32,
    ]
    .map(|scalar| f32x4_splat(scalar));
    let w = w as usize;
    let image = level.image.as_ptr();
    let out = out.as_mut_ptr();
    for j in 0..PADDED {
        unsafe {
            let row = image.add((y0 - reach) as usize * w + j * w + (x0 - reach) as usize);
            let below = row.add(w);
            let target = out.add(j * PADDED);
            for column in [0, 4, PADDED - 4] {
                v128_store(
                    target.add(column) as *mut v128,
                    interpolate(row.add(column), below.add(column), weights),
                );
            }
        }
    }
}

#[inline(always)]
fn widen(v: v128) -> (v128, v128) {
    (
        f64x2_promote_low_f32x4(v),
        f64x2_promote_low_f32x4(i32x4_shuffle::<2, 3, 0, 1>(v, v)),
    )
}

#[inline(always)]
fn sum_f64(v: v128) -> f64 {
    f64x2_extract_lane::<0>(v) + f64x2_extract_lane::<1>(v)
}

unsafe fn gradients(window: &mut Window) -> (f64, f64, f64, f64) {
    let patch = window.patch.as_ptr();
    let half = f32x4_splat(0.5);
    let zero = f64x2_splat(0.0);
    let (mut total, mut xx, mut yy, mut xy) = (zero, zero, zero, zero);
    let mut tail = (0.0, 0.0, 0.0, 0.0);
    for j in 0..SIDE {
        let base = (j + 1) * PADDED + 1;
        for column in [0, 4] {
            let at = patch.add(base + column);
            let center = v128_load(at as *const v128);
            let gx = f32x4_mul(
                f32x4_sub(
                    v128_load(at.add(1) as *const v128),
                    v128_load(at.sub(1) as *const v128),
                ),
                half,
            );
            let gy = f32x4_mul(
                f32x4_sub(
                    v128_load(at.add(PADDED) as *const v128),
                    v128_load(at.sub(PADDED) as *const v128),
                ),
                half,
            );
            let target = j * SIDE + column;
            v128_store(
                window.template.as_mut_ptr().add(target) as *mut v128,
                center,
            );
            v128_store(window.gx.as_mut_ptr().add(target) as *mut v128, gx);
            v128_store(window.gy.as_mut_ptr().add(target) as *mut v128, gy);
            let (c0, c1) = widen(center);
            let (x0, x1) = widen(gx);
            let (y0, y1) = widen(gy);
            total = f64x2_add(total, f64x2_add(c0, c1));
            xx = f64x2_add(xx, f64x2_add(f64x2_mul(x0, x0), f64x2_mul(x1, x1)));
            yy = f64x2_add(yy, f64x2_add(f64x2_mul(y0, y0), f64x2_mul(y1, y1)));
            xy = f64x2_add(xy, f64x2_add(f64x2_mul(x0, y0), f64x2_mul(x1, y1)));
        }
        let at = base + SIDE - 1;
        let center = *patch.add(at);
        let gx = (*patch.add(at + 1) as f64 - *patch.add(at - 1) as f64) / 2.0;
        let gy = (*patch.add(at + PADDED) as f64 - *patch.add(at - PADDED) as f64) / 2.0;
        let target = j * SIDE + SIDE - 1;
        window.template[target] = center;
        window.gx[target] = gx as f32;
        window.gy[target] = gy as f32;
        tail.0 += center as f64;
        tail.1 += gx * gx;
        tail.2 += gy * gy;
        tail.3 += gx * gy;
    }
    (
        sum_f64(total) + tail.0,
        sum_f64(xx) + tail.1,
        sum_f64(yy) + tail.2,
        sum_f64(xy) + tail.3,
    )
}
