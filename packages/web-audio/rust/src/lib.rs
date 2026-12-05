use std::arch::wasm32::*;

const FRAMES: usize = 128;
static mut BUFFERS: [[f32; FRAMES]; 5] = [[0.0; FRAMES]; 5];

#[unsafe(no_mangle)]
pub extern "C" fn buffers() -> *mut f32 {
    (&raw mut BUFFERS).cast()
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn reset(frames: usize) {
    for channel in [3, 4] {
        unsafe { buffers().add(channel * FRAMES).write_bytes(0, frames) };
    }
}

#[unsafe(no_mangle)]
#[target_feature(enable = "simd128")]
pub unsafe extern "C" fn add(offset: usize, frames: usize) {
    let base = buffers();
    for channel in 0..2 {
        unsafe {
            let pcm = base.add(channel * FRAMES);
            let gains = base.add(2 * FRAMES);
            let sum = base.add((channel + 3) * FRAMES + offset);
            for i in (0..frames / 4 * 4).step_by(4) {
                let contribution =
                    f32x4_mul(v128_load(pcm.add(i).cast()), v128_load(gains.add(i).cast()));
                v128_store(
                    sum.add(i).cast(),
                    f32x4_add(v128_load(sum.add(i).cast()), contribution),
                );
            }
            for i in frames / 4 * 4..frames {
                *sum.add(i) += *pcm.add(i) * *gains.add(i);
            }
        }
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn limit(frames: usize) {
    for channel in [3, 4] {
        for i in 0..frames {
            let sample = unsafe { &mut *buffers().add(channel * FRAMES + i) };
            let excess = sample.abs() - 0.8;
            if excess > 0.0 {
                *sample = (0.8 + excess / (1.0 + 5.0 * excess)).copysign(*sample);
            }
        }
    }
}
