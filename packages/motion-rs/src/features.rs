use crate::math::sqrt;
use crate::Level;
use alloc::vec::Vec;

const CORNER_REACH: isize = 2;
const QUALITY: f64 = 0.03;
const MIN_TEXTURE: f64 = 4.0;
const MAX_FEATURES: usize = 96;

pub(crate) fn fill_pyramid(pyramid: &mut [Level]) {
    for level in 1..pyramid.len() {
        let (lower, upper) = pyramid.split_at_mut(level);
        let source = &lower[level - 1];
        let target = &mut upper[0];
        let (w, tw) = (source.width, target.width);
        for (y, out) in target.image.chunks_exact_mut(tw).enumerate() {
            let top = &source.image[2 * y * w..2 * y * w + 2 * tw];
            let bottom = &source.image[(2 * y + 1) * w..(2 * y + 1) * w + 2 * tw];
            for ((value, above), below) in out
                .iter_mut()
                .zip(top.chunks_exact(2))
                .zip(bottom.chunks_exact(2))
            {
                *value = 0.25 * (above[0] + above[1] + below[0] + below[1]);
            }
        }
    }
}

pub(crate) fn pick_features(
    level: &Level,
    cell: usize,
    tables: [&mut Vec<f64>; 3],
    points: &mut [f32],
    scores: &mut [f32],
    ranked: &mut [f32],
) -> usize {
    let (w, h) = (level.width, level.height);
    let image = &level.image;
    let stride = w + 1;
    let [xx, yy, xy] = tables;
    for y in 0..h {
        let up = y.saturating_sub(1) * w;
        let down = (y + 1).min(h - 1) * w;
        for x in 0..w {
            let gx = (image[y * w + (x + 1).min(w - 1)] as f64
                - image[y * w + x.saturating_sub(1)] as f64)
                / 2.0;
            let gy = (image[down + x] as f64 - image[up + x] as f64) / 2.0;
            let at = (y + 1) * stride + x + 1;
            xx[at] = gx * gx + xx[at - 1] + xx[at - stride] - xx[at - stride - 1];
            yy[at] = gy * gy + yy[at - 1] + yy[at - stride] - yy[at - stride - 1];
            xy[at] = gx * gy + xy[at - 1] + xy[at - stride] - xy[at - stride - 1];
        }
    }
    let reach = CORNER_REACH;
    let area = ((2 * reach + 1) * (2 * reach + 1)) as f64;
    let stride = stride as isize;
    let sum = |table: &[f64], x: isize, y: isize| {
        table[((y + reach + 1) * stride + x + reach + 1) as usize]
            - table[((y - reach) * stride + x + reach + 1) as usize]
            - table[((y + reach + 1) * stride + x - reach) as usize]
            + table[((y - reach) * stride + x - reach) as usize]
    };
    let margin = reach + 1;
    let (wi, hi, celli) = (w as isize, h as isize, cell as isize);
    let cells_x = (w / cell).max(1) as isize;
    let cells_y = (h / cell).max(1) as isize;
    let mut best = 0.0f64;
    let mut count = 0;
    for cy in 0..cells_y {
        for cx in 0..cells_x {
            let mut score = 0.0f64;
            let mut pick_x = 0;
            let mut pick_y = 0;
            let end_y = (hi - margin).min((cy + 1) * celli);
            let end_x = (wi - margin).min((cx + 1) * celli);
            for y in margin.max(cy * celli)..end_y {
                for x in margin.max(cx * celli)..end_x {
                    let sxx = sum(xx, x, y) / area;
                    let syy = sum(yy, x, y) / area;
                    let sxy = sum(xy, x, y) / area;
                    let half = (sxx - syy) / 2.0;
                    let eigen = (sxx + syy) / 2.0 - sqrt(half * half + sxy * sxy);
                    if eigen <= score {
                        continue;
                    }
                    score = eigen;
                    pick_x = x;
                    pick_y = y;
                }
            }
            if score < MIN_TEXTURE {
                continue;
            }
            points[2 * count] = pick_x as f32;
            points[2 * count + 1] = pick_y as f32;
            scores[count] = score as f32;
            best = best.max(score);
            count += 1;
        }
    }
    ranked[..count].copy_from_slice(&scores[..count]);
    ranked[..count].sort_unstable_by(|p, q| q.total_cmp(p));
    let strongest = if count == 0 {
        0.0
    } else {
        ranked[count.min(MAX_FEATURES) - 1] as f64
    };
    let floor = (QUALITY * best).max(strongest);
    let mut kept = 0;
    for index in 0..count {
        if kept >= MAX_FEATURES {
            break;
        }
        if (scores[index] as f64) < floor {
            continue;
        }
        points[2 * kept] = points[2 * index];
        points[2 * kept + 1] = points[2 * index + 1];
        kept += 1;
    }
    kept
}
