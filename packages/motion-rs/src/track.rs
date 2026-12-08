use crate::math::{floor, sqrt};
use crate::simd::F32x4;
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
    let x0 = floor(x);
    let y0 = floor(y);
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

#[inline(always)]
unsafe fn interpolate(row: *const f32, below: *const f32, weights: [F32x4; 4]) -> F32x4 {
    weights[0]
        .mul(F32x4::load(row))
        .add(weights[1].mul(F32x4::load(row.add(1))))
        .add(
            weights[2]
                .mul(F32x4::load(below))
                .add(weights[3].mul(F32x4::load(below.add(1)))),
        )
}

fn bilinear(fx: f64, fy: f64) -> [f32; 4] {
    [
        ((1.0 - fx) * (1.0 - fy)) as f32,
        (fx * (1.0 - fy)) as f32,
        ((1.0 - fx) * fy) as f32,
        (fx * fy) as f32,
    ]
}

fn read_window(level: &Level, x: f64, y: f64, out: &mut [f32; PADDED * PADDED]) {
    let (w, h) = (level.width as isize, level.height as isize);
    let x0 = floor(x);
    let y0 = floor(y);
    let scalars = bilinear(x - x0, y - y0);
    let (x0, y0) = (x0 as isize, y0 as isize);
    if !(x0 - RADIUS >= 0 && y0 - RADIUS >= 0 && x0 + RADIUS + 1 < w && y0 + RADIUS + 1 < h) {
        return read_patch(level, x, y, RADIUS, out);
    }
    let weights = scalars.map(F32x4::splat);
    let w = w as usize;
    let image = level.image.as_ptr();
    let out = out.as_mut_ptr();
    for j in 0..SIDE {
        unsafe {
            let row = image.add((y0 - RADIUS) as usize * w + j * w + (x0 - RADIUS) as usize);
            let below = row.add(w);
            let target = out.add(j * SIDE);
            interpolate(row, below, weights).store(target);
            interpolate(row.add(4), below.add(4), weights).store(target.add(4));
            *target.add(8) = scalars[0] * *row.add(8)
                + scalars[1] * *row.add(9)
                + scalars[2] * *below.add(8)
                + scalars[3] * *below.add(9);
        }
    }
}

fn read_template(level: &Level, x: f64, y: f64, out: &mut [f32; PADDED * PADDED]) {
    let reach = RADIUS + 1;
    let (w, h) = (level.width as isize, level.height as isize);
    let x0 = floor(x);
    let y0 = floor(y);
    let scalars = bilinear(x - x0, y - y0);
    let (x0, y0) = (x0 as isize, y0 as isize);
    if !(x0 - reach >= 0 && y0 - reach >= 0 && x0 + reach + 1 < w && y0 + reach + 1 < h) {
        return read_patch(level, x, y, reach, out);
    }
    let weights = scalars.map(F32x4::splat);
    let w = w as usize;
    let image = level.image.as_ptr();
    let out = out.as_mut_ptr();
    for j in 0..PADDED {
        unsafe {
            let row = image.add((y0 - reach) as usize * w + j * w + (x0 - reach) as usize);
            let below = row.add(w);
            let target = out.add(j * PADDED);
            for column in [0, 4, PADDED - 4] {
                interpolate(row.add(column), below.add(column), weights).store(target.add(column));
            }
        }
    }
}

unsafe fn residual(window: &Window, template_spread: f64) -> Option<(f64, f64)> {
    let patch = window.patch.as_ptr();
    let template = window.template.as_ptr();
    let gx = window.gx.as_ptr();
    let gy = window.gy.as_ptr();
    let chunks = AREA / 4;
    let last = AREA - 1;
    let mut total = F32x4::splat(0.0);
    for chunk in 0..chunks {
        total = total.add(F32x4::load(patch.add(4 * chunk)));
    }
    let mean = (total.sum() + *patch.add(last) as f64) / AREA as f64;
    let mean4 = F32x4::splat(mean as f32);
    let mut squares = F32x4::splat(0.0);
    for chunk in 0..chunks {
        let centered = F32x4::load(patch.add(4 * chunk)).sub(mean4);
        squares = squares.add(centered.mul(centered));
    }
    let tail = *patch.add(last) as f64 - mean;
    let spread = squares.sum() + tail * tail;
    if spread <= 0.0 {
        return None;
    }
    let gain = sqrt(template_spread / spread);
    let gain4 = F32x4::splat(gain as f32);
    let mut bx = F32x4::splat(0.0);
    let mut by = F32x4::splat(0.0);
    for chunk in 0..chunks {
        let at = 4 * chunk;
        let error =
            F32x4::load(template.add(at)).sub(F32x4::load(patch.add(at)).sub(mean4).mul(gain4));
        bx = bx.add(error.mul(F32x4::load(gx.add(at))));
        by = by.add(error.mul(F32x4::load(gy.add(at))));
    }
    let error = *template.add(last) as f64 - tail * gain;
    Some((
        bx.sum() + error * *gx.add(last) as f64,
        by.sum() + error * *gy.add(last) as f64,
    ))
}

unsafe fn gradients(window: &mut Window) -> (f64, f64, f64, f64) {
    let patch = window.patch.as_ptr();
    let half = F32x4::splat(0.5);
    let (mut total, mut xx, mut yy, mut xy) = (0.0, 0.0, 0.0, 0.0);
    for j in 0..SIDE {
        let base = (j + 1) * PADDED + 1;
        for column in [0, 4] {
            let at = patch.add(base + column);
            let center = F32x4::load(at);
            let gx = F32x4::load(at.add(1)).sub(F32x4::load(at.sub(1))).mul(half);
            let gy = F32x4::load(at.add(PADDED))
                .sub(F32x4::load(at.sub(PADDED)))
                .mul(half);
            let target = j * SIDE + column;
            center.store(window.template.as_mut_ptr().add(target));
            gx.store(window.gx.as_mut_ptr().add(target));
            gy.store(window.gy.as_mut_ptr().add(target));
            let (c, x, y) = (center.lanes(), gx.lanes(), gy.lanes());
            for lane in 0..4 {
                let (gx, gy) = (x[lane] as f64, y[lane] as f64);
                total += c[lane] as f64;
                xx += gx * gx;
                yy += gy * gy;
                xy += gx * gy;
            }
        }
        let at = base + SIDE - 1;
        let center = *patch.add(at);
        let gx = (*patch.add(at + 1) as f64 - *patch.add(at - 1) as f64) / 2.0;
        let gy = (*patch.add(at + PADDED) as f64 - *patch.add(at - PADDED) as f64) / 2.0;
        let target = j * SIDE + SIDE - 1;
        window.template[target] = center;
        window.gx[target] = gx as f32;
        window.gy[target] = gy as f32;
        total += center as f64;
        xx += gx * gx;
        yy += gy * gy;
        xy += gx * gy;
    }
    (total, xx, yy, xy)
}
