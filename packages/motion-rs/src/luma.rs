use alloc::vec::Vec;

pub(crate) struct Plane {
    pub(crate) offset: usize,
    pub(crate) row_stride: usize,
    pub(crate) pixel_stride: usize,
    pub(crate) factor: usize,
    pub(crate) rotation: usize,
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
    let (scaled_width, scaled_height) = if plane.rotation.is_multiple_of(180) {
        (width, height)
    } else {
        (height, width)
    };
    let span = scaled_width * factor;
    let share = 1.0 / (factor * factor) as f64;
    sums.clear();
    sums.resize(span, 0);
    for sy in 0..scaled_height {
        sums.fill(0);
        for dy in 0..factor {
            let row = plane.offset + (sy * factor + dy) * plane.row_stride;
            if plane.pixel_stride == 1 {
                for (sum, byte) in sums.iter_mut().zip(&bytes[row..row + span]) {
                    *sum += *byte as u16;
                }
                continue;
            }
            for (index, sum) in sums.iter_mut().enumerate() {
                *sum += bytes[row + index * plane.pixel_stride] as u16;
            }
        }
        for (sx, block) in sums.chunks_exact(factor).enumerate() {
            let sum: u32 = block.iter().map(|value| *value as u32).sum();
            let at = match plane.rotation {
                90 => sx * width + (scaled_height - 1 - sy),
                180 => (scaled_height - 1 - sy) * width + (scaled_width - 1 - sx),
                270 => (scaled_width - 1 - sx) * width + sy,
                _ => sy * width + sx,
            };
            out[at] = (sum as f64 * share) as f32;
        }
    }
}

#[cfg(target_arch = "wasm32")]
pub(crate) fn rgba(bytes: &[u8], out: &mut [f32]) {
    for (value, pixel) in out.iter_mut().zip(bytes.chunks_exact(4)) {
        *value =
            (0.299 * pixel[0] as f64 + 0.587 * pixel[1] as f64 + 0.114 * pixel[2] as f64) as f32;
    }
}

#[cfg(test)]
mod tests {
    use super::{box_average, Plane};

    fn scaled(rotation: usize) -> Vec<f32> {
        let bytes: Vec<u8> = (0..8).map(|index| index * 10).collect();
        let (width, height) = if rotation % 180 == 0 { (4, 2) } else { (2, 4) };
        let mut out = alloc::vec![0.0; 8];
        let plane = Plane {
            offset: 0,
            row_stride: 4,
            pixel_stride: 1,
            factor: 1,
            rotation,
        };
        box_average(&bytes, &plane, &mut Vec::new(), &mut out, width, height);
        out
    }

    #[test]
    fn a_frame_keeps_its_orientation_without_rotation() {
        assert_eq!(scaled(0), [0.0, 10.0, 20.0, 30.0, 40.0, 50.0, 60.0, 70.0]);
    }

    #[test]
    fn a_rotated_frame_is_turned_upright() {
        assert_eq!(scaled(90), [40.0, 0.0, 50.0, 10.0, 60.0, 20.0, 70.0, 30.0]);
        assert_eq!(scaled(180), [70.0, 60.0, 50.0, 40.0, 30.0, 20.0, 10.0, 0.0]);
        assert_eq!(scaled(270), [30.0, 70.0, 20.0, 60.0, 10.0, 50.0, 0.0, 40.0]);
    }

    #[test]
    fn each_block_is_averaged_past_the_offset_padding_and_pixel_stride() {
        let bytes = [
            9, 9, 10, 0, 20, 0, 30, 0, 50, 0, 7, 7, 30, 0, 40, 0, 70, 0, 90, 0, 7, 7,
        ];
        let plane = Plane {
            offset: 2,
            row_stride: 10,
            pixel_stride: 2,
            factor: 2,
            rotation: 0,
        };
        let mut out = alloc::vec![0.0; 2];
        box_average(&bytes, &plane, &mut Vec::new(), &mut out, 2, 1);
        assert_eq!(out, [25.0, 60.0]);
    }
}
