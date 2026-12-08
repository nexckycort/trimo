use core::ffi::c_void;

use alloc::boxed::Box;

use crate::luma::Plane;
use crate::Estimator;

type Env = *const *const *const c_void;
type Object = *mut c_void;

const SET_DOUBLE_ARRAY_REGION: usize = 214;
const GET_DIRECT_BUFFER_ADDRESS: usize = 230;
const GET_DIRECT_BUFFER_CAPACITY: usize = 231;

#[no_mangle]
pub extern "system" fn Java_expo_modules_trimoengine_NativeMotionEstimator_create(
    _env: Env,
    _class: Object,
    width: i32,
    height: i32,
) -> i64 {
    Box::into_raw(Box::new(Estimator::new(width as usize, height as usize))) as i64
}

#[no_mangle]
pub unsafe extern "system" fn Java_expo_modules_trimoengine_NativeMotionEstimator_release(
    _env: Env,
    _class: Object,
    handle: i64,
) {
    drop(Box::from_raw(handle as *mut Estimator));
}

#[allow(clippy::too_many_arguments)]
#[no_mangle]
pub unsafe extern "system" fn Java_expo_modules_trimoengine_NativeMotionEstimator_estimate(
    env: Env,
    _class: Object,
    handle: i64,
    buffer: Object,
    offset: i32,
    row_stride: i32,
    pixel_stride: i32,
    factor: i32,
    rotation: i32,
    out: Object,
) -> u8 {
    let table = *env;
    let address: unsafe extern "system" fn(Env, Object) -> *mut c_void =
        core::mem::transmute(*table.add(GET_DIRECT_BUFFER_ADDRESS));
    let capacity: unsafe extern "system" fn(Env, Object) -> i64 =
        core::mem::transmute(*table.add(GET_DIRECT_BUFFER_CAPACITY));
    let write: unsafe extern "system" fn(Env, Object, i32, i32, *const f64) =
        core::mem::transmute(*table.add(SET_DOUBLE_ARRAY_REGION));
    let estimator = &mut *(handle as *mut Estimator);
    let data = address(env, buffer) as *const u8;
    let size = capacity(env, buffer);
    let plane = Plane {
        offset: offset.max(0) as usize,
        row_stride: row_stride.max(0) as usize,
        pixel_stride: pixel_stride.max(1) as usize,
        factor: factor.max(1) as usize,
        rotation: rotation.rem_euclid(360) as usize,
    };
    if data.is_null() || size < 0 || !fits(estimator, &plane, size as usize) {
        return 0;
    }
    let result = estimator.next_plane(core::slice::from_raw_parts(data, size as usize), &plane);
    write(env, out, 0, result.len() as i32, result.as_ptr());
    1
}

fn fits(estimator: &Estimator, plane: &Plane, size: usize) -> bool {
    let (columns, rows) = if plane.rotation.is_multiple_of(180) {
        (estimator.width, estimator.height)
    } else {
        (estimator.height, estimator.width)
    };
    plane.rotation.is_multiple_of(90)
        && plane.offset
            + (rows * plane.factor - 1) * plane.row_stride
            + (columns * plane.factor - 1) * plane.pixel_stride
            < size
}

#[cfg(not(test))]
mod runtime {
    use core::alloc::{GlobalAlloc, Layout};

    #[link(name = "c")]
    extern "C" {
        fn malloc(size: usize) -> *mut u8;
        fn free(pointer: *mut u8);
        fn posix_memalign(out: *mut *mut u8, align: usize, size: usize) -> i32;
        fn abort() -> !;
    }

    struct Malloc;

    unsafe impl GlobalAlloc for Malloc {
        unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
            if layout.align() <= core::mem::size_of::<usize>() {
                return malloc(layout.size());
            }
            let mut out = core::ptr::null_mut();
            if posix_memalign(&mut out, layout.align(), layout.size()) == 0 {
                out
            } else {
                core::ptr::null_mut()
            }
        }

        unsafe fn dealloc(&self, pointer: *mut u8, _layout: Layout) {
            free(pointer)
        }
    }

    #[global_allocator]
    static ALLOCATOR: Malloc = Malloc;

    #[panic_handler]
    fn panic(_info: &core::panic::PanicInfo) -> ! {
        unsafe { abort() }
    }
}
