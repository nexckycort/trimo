#[cfg(target_arch = "aarch64")]
use core::arch::aarch64::*;
#[cfg(target_arch = "wasm32")]
use core::arch::wasm32::*;

#[cfg(target_arch = "wasm32")]
type Lanes = v128;
#[cfg(target_arch = "aarch64")]
type Lanes = float32x4_t;
#[cfg(not(any(target_arch = "wasm32", target_arch = "aarch64")))]
type Lanes = [f32; 4];

#[derive(Clone, Copy)]
pub(crate) struct F32x4(Lanes);

#[cfg(target_arch = "wasm32")]
impl F32x4 {
    #[inline(always)]
    pub(crate) fn splat(value: f32) -> Self {
        Self(f32x4_splat(value))
    }
    #[inline(always)]
    pub(crate) unsafe fn load(at: *const f32) -> Self {
        Self(v128_load(at as *const v128))
    }
    #[inline(always)]
    pub(crate) unsafe fn store(self, at: *mut f32) {
        v128_store(at as *mut v128, self.0)
    }
    #[inline(always)]
    pub(crate) fn add(self, other: Self) -> Self {
        Self(f32x4_add(self.0, other.0))
    }
    #[inline(always)]
    pub(crate) fn sub(self, other: Self) -> Self {
        Self(f32x4_sub(self.0, other.0))
    }
    #[inline(always)]
    pub(crate) fn mul(self, other: Self) -> Self {
        Self(f32x4_mul(self.0, other.0))
    }
    #[inline(always)]
    pub(crate) fn lanes(self) -> [f32; 4] {
        [
            f32x4_extract_lane::<0>(self.0),
            f32x4_extract_lane::<1>(self.0),
            f32x4_extract_lane::<2>(self.0),
            f32x4_extract_lane::<3>(self.0),
        ]
    }
}

#[cfg(target_arch = "aarch64")]
impl F32x4 {
    #[inline(always)]
    pub(crate) fn splat(value: f32) -> Self {
        Self(unsafe { vdupq_n_f32(value) })
    }
    #[inline(always)]
    pub(crate) unsafe fn load(at: *const f32) -> Self {
        Self(vld1q_f32(at))
    }
    #[inline(always)]
    pub(crate) unsafe fn store(self, at: *mut f32) {
        vst1q_f32(at, self.0)
    }
    #[inline(always)]
    pub(crate) fn add(self, other: Self) -> Self {
        Self(unsafe { vaddq_f32(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn sub(self, other: Self) -> Self {
        Self(unsafe { vsubq_f32(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn mul(self, other: Self) -> Self {
        Self(unsafe { vmulq_f32(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn lanes(self) -> [f32; 4] {
        let mut out = [0.0; 4];
        unsafe { vst1q_f32(out.as_mut_ptr(), self.0) };
        out
    }
}

#[cfg(not(any(target_arch = "wasm32", target_arch = "aarch64")))]
impl F32x4 {
    #[inline(always)]
    pub(crate) fn splat(value: f32) -> Self {
        Self([value; 4])
    }
    #[inline(always)]
    pub(crate) unsafe fn load(at: *const f32) -> Self {
        Self(core::ptr::read_unaligned(at as *const [f32; 4]))
    }
    #[inline(always)]
    pub(crate) unsafe fn store(self, at: *mut f32) {
        core::ptr::write_unaligned(at as *mut [f32; 4], self.0)
    }
    #[inline(always)]
    pub(crate) fn add(self, other: Self) -> Self {
        Self(core::array::from_fn(|lane| self.0[lane] + other.0[lane]))
    }
    #[inline(always)]
    pub(crate) fn sub(self, other: Self) -> Self {
        Self(core::array::from_fn(|lane| self.0[lane] - other.0[lane]))
    }
    #[inline(always)]
    pub(crate) fn mul(self, other: Self) -> Self {
        Self(core::array::from_fn(|lane| self.0[lane] * other.0[lane]))
    }
    #[inline(always)]
    pub(crate) fn lanes(self) -> [f32; 4] {
        self.0
    }
}

impl F32x4 {
    #[inline(always)]
    pub(crate) fn sum(self) -> f64 {
        self.lanes().iter().map(|lane| *lane as f64).sum()
    }
}
