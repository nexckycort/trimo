use alloc::vec::Vec;

pub(crate) struct Plane {
    pub(crate) offset: usize,
    pub(crate) row_stride: usize,
    pub(crate) factor: usize,
}

pub(crate) fn box_average(
    bytes: &[u8],
    plane: &Plane,
    sums: &mut Vec<u16>,
    out: &mut [f32],
    width: usize,
    height: usize,
) {
    let factor = plane.factor;
    let span = width * factor;
    let share = 1.0 / (factor * factor) as f64;
    sums.clear();
    sums.resize(span, 0);
    for sy in 0..height {
        sums.fill(0);
        for dy in 0..factor {
            let row = plane.offset + (sy * factor + dy) * plane.row_stride;
            for (sum, byte) in sums.iter_mut().zip(&bytes[row..row + span]) {
                *sum += *byte as u16;
            }
        }
        let row = &mut out[sy * width..(sy + 1) * width];
        match factor {
            2 => fold::<2>(sums, row),
            4 => fold::<4>(sums, row),
            _ => {
                for (value, block) in row.iter_mut().zip(sums.chunks_exact(factor)) {
                    let sum: u32 = block.iter().map(|value| *value as u32).sum();
                    *value = (sum as f64 * share) as f32;
                }
            }
        }
    }
}

fn fold<const FACTOR: usize>(sums: &[u16], out: &mut [f32]) {
    let share = 1.0 / (FACTOR * FACTOR) as f32;
    for (value, block) in out.iter_mut().zip(sums.as_chunks::<FACTOR>().0) {
        let sum: u16 = block.iter().sum();
        *value = sum as f32 * share;
    }
}

pub(crate) fn rgba(bytes: &[u8], out: &mut [f32]) {
    for (value, pixel) in out.iter_mut().zip(bytes.chunks_exact(4)) {
        *value =
            (0.299 * pixel[0] as f64 + 0.587 * pixel[1] as f64 + 0.114 * pixel[2] as f64) as f32;
    }
}

#[cfg(test)]
mod tests {
    use super::{box_average, Plane};

    #[test]
    fn each_block_is_averaged_past_the_offset_and_padding() {
        let bytes = [9, 9, 10, 20, 30, 50, 7, 30, 40, 70, 90, 7];
        let plane = Plane {
            offset: 2,
            row_stride: 5,
            factor: 2,
        };
        let mut out = alloc::vec![0.0; 2];
        box_average(&bytes, &plane, &mut Vec::new(), &mut out, 2, 1);
        assert_eq!(out, [25.0, 60.0]);
    }
}
