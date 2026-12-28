#![allow(clippy::missing_safety_doc)]

use crate::{png::encode_rgba, shapes::rasterize, wire::decode};

#[no_mangle]
pub extern "C" fn graphics_wire_version() -> u32 {
    1
}

#[no_mangle]
pub extern "C" fn graphics_alloc(count: usize) -> *mut f64 {
    Box::into_raw(vec![0f64; count].into_boxed_slice()) as *mut f64
}

#[no_mangle]
pub unsafe extern "C" fn graphics_free(pointer: *mut u8, bytes: usize) {
    drop(Box::from_raw(core::ptr::slice_from_raw_parts_mut(
        pointer, bytes,
    )));
}

#[no_mangle]
pub unsafe extern "C" fn graphics_free_input(pointer: *mut f64, count: usize) {
    drop(Box::from_raw(core::ptr::slice_from_raw_parts_mut(
        pointer, count,
    )));
}

/// Returns null on invalid input, otherwise a block holding the PNG length as a little-endian u32 followed by the PNG.
#[no_mangle]
pub unsafe extern "C" fn graphics_render(
    input: *const f64,
    count: usize,
    width: u32,
    height: u32,
) -> *mut u8 {
    let values = core::slice::from_raw_parts(input, count);
    let Some(rgba) =
        decode(values).and_then(|paints| rasterize(width as usize, height as usize, &paints))
    else {
        return core::ptr::null_mut();
    };
    let Some(png) = encode_rgba(width, height, &rgba) else {
        return core::ptr::null_mut();
    };
    let mut block = (png.len() as u32).to_le_bytes().to_vec();
    block.extend_from_slice(&png);
    Box::into_raw(block.into_boxed_slice()) as *mut u8
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::wire::ELLIPSE;

    #[test]
    fn renders_a_png_block_and_rejects_bad_input() {
        let values = [ELLIPSE, 255., 0., 0., 8., 8., 6., 6.];
        let png = unsafe { graphics_render(values.as_ptr(), values.len(), 16, 16) };
        assert!(!png.is_null());
        let length = u32::from_le_bytes(
            unsafe { core::slice::from_raw_parts(png, 4) }
                .try_into()
                .unwrap(),
        ) as usize;
        assert_eq!(
            unsafe { core::slice::from_raw_parts(png.add(4), 8) },
            b"\x89PNG\r\n\x1a\n"
        );
        unsafe { graphics_free(png, length + 4) };
        assert!(unsafe { graphics_render(values.as_ptr(), 3, 16, 16) }.is_null());
    }
}
