#![allow(clippy::missing_safety_doc)]

use crate::luma::{box_average, rgba, Plane};
use crate::similarity::{fit_similarity, Similarity};
use crate::Estimator;
use alloc::boxed::Box;

#[no_mangle]
pub extern "C" fn motion_create(width: usize, height: usize) -> *mut Estimator {
    Box::into_raw(Box::new(Estimator::new(width, height)))
}

#[no_mangle]
pub unsafe extern "C" fn motion_bytes(estimator: *mut Estimator, size: usize) -> *mut u8 {
    let estimator = &mut *estimator;
    if estimator.bytes.len() < size {
        estimator.bytes = alloc::vec![0; size];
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
    let plane = Plane {
        offset,
        row_stride: stride,
        pixel_stride: 1,
        factor,
        rotation: 0,
    };
    let (width, height) = (estimator.width, estimator.height);
    box_average(
        &estimator.bytes,
        &plane,
        &mut estimator.sums,
        &mut estimator.pyramids[estimator.latest][0].image,
        width,
        height,
    );
}

#[no_mangle]
pub unsafe extern "C" fn motion_rgba_luma(estimator: *mut Estimator) {
    let estimator = &mut *estimator;
    rgba(
        &estimator.bytes,
        &mut estimator.pyramids[estimator.latest][0].image,
    );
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
        estimator.from = alloc::vec![0.0; 2 * count];
        estimator.to = alloc::vec![0.0; 2 * count];
        estimator.weights = alloc::vec![0.0; count];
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
