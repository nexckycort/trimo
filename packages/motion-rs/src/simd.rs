#[cfg(target_arch = "aarch64")]
use core::arch::aarch64::*;
#[cfg(target_arch = "wasm32")]
use core::arch::wasm32::*;
#[cfg(target_arch = "x86_64")]
use core::arch::x86_64::*;

#[cfg(target_arch = "wasm32")]
type Lanes = v128;
#[cfg(target_arch = "aarch64")]
type Lanes = float32x4_t;
#[cfg(target_arch = "x86_64")]
type Lanes = __m128;
#[cfg(not(any(
    target_arch = "wasm32",
    target_arch = "aarch64",
    target_arch = "x86_64"
)))]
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
    pub(crate) fn div(self, other: Self) -> Self {
        Self(f32x4_div(self.0, other.0))
    }
    #[inline(always)]
    pub(crate) fn max(self, other: Self) -> Self {
        Self(f32x4_pmax(self.0, other.0))
    }
    #[inline(always)]
    pub(crate) fn abs(self) -> Self {
        Self(f32x4_abs(self.0))
    }
    #[inline(always)]
    pub(crate) fn min(self, other: Self) -> Self {
        Self(f32x4_pmin(self.0, other.0))
    }
    #[inline(always)]
    pub(crate) fn at_most(self, other: Self) -> Self {
        Self(v128_and(f32x4_le(self.0, other.0), f32x4_splat(1.0)))
    }
    #[inline(always)]
    pub(crate) fn plus(self, a: Self, b: Self) -> Self {
        Self(f32x4_add(self.0, f32x4_mul(a.0, b.0)))
    }
    #[inline(always)]
    pub(crate) fn minus(self, a: Self, b: Self) -> Self {
        Self(f32x4_sub(self.0, f32x4_mul(a.0, b.0)))
    }
    #[inline(always)]
    pub(crate) fn sqrt(self) -> Self {
        Self(f32x4_sqrt(self.0))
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
    pub(crate) fn div(self, other: Self) -> Self {
        Self(unsafe { vdivq_f32(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn max(self, other: Self) -> Self {
        Self(unsafe { vmaxq_f32(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn abs(self) -> Self {
        Self(unsafe { vabsq_f32(self.0) })
    }
    #[inline(always)]
    pub(crate) fn min(self, other: Self) -> Self {
        Self(unsafe { vminq_f32(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn at_most(self, other: Self) -> Self {
        Self(unsafe {
            vreinterpretq_f32_u32(vandq_u32(
                vcleq_f32(self.0, other.0),
                vreinterpretq_u32_f32(vdupq_n_f32(1.0)),
            ))
        })
    }
    #[inline(always)]
    pub(crate) fn plus(self, a: Self, b: Self) -> Self {
        Self(unsafe { vfmaq_f32(self.0, a.0, b.0) })
    }
    #[inline(always)]
    pub(crate) fn minus(self, a: Self, b: Self) -> Self {
        Self(unsafe { vfmsq_f32(self.0, a.0, b.0) })
    }
    #[inline(always)]
    pub(crate) fn sqrt(self) -> Self {
        Self(unsafe { vsqrtq_f32(self.0) })
    }
    #[inline(always)]
    pub(crate) fn lanes(self) -> [f32; 4] {
        let mut out = [0.0; 4];
        unsafe { vst1q_f32(out.as_mut_ptr(), self.0) };
        out
    }
}

#[cfg(target_arch = "x86_64")]
impl F32x4 {
    #[inline(always)]
    pub(crate) fn splat(value: f32) -> Self {
        Self(unsafe { _mm_set1_ps(value) })
    }
    #[inline(always)]
    pub(crate) unsafe fn load(at: *const f32) -> Self {
        Self(_mm_loadu_ps(at))
    }
    #[inline(always)]
    pub(crate) unsafe fn store(self, at: *mut f32) {
        _mm_storeu_ps(at, self.0)
    }
    #[inline(always)]
    pub(crate) fn add(self, other: Self) -> Self {
        Self(unsafe { _mm_add_ps(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn sub(self, other: Self) -> Self {
        Self(unsafe { _mm_sub_ps(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn mul(self, other: Self) -> Self {
        Self(unsafe { _mm_mul_ps(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn div(self, other: Self) -> Self {
        Self(unsafe { _mm_div_ps(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn max(self, other: Self) -> Self {
        Self(unsafe { _mm_max_ps(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn min(self, other: Self) -> Self {
        Self(unsafe { _mm_min_ps(self.0, other.0) })
    }
    #[inline(always)]
    pub(crate) fn abs(self) -> Self {
        Self(unsafe { _mm_andnot_ps(_mm_set1_ps(-0.0), self.0) })
    }
    #[inline(always)]
    pub(crate) fn at_most(self, other: Self) -> Self {
        Self(unsafe { _mm_and_ps(_mm_cmple_ps(self.0, other.0), _mm_set1_ps(1.0)) })
    }
    #[inline(always)]
    pub(crate) fn plus(self, a: Self, b: Self) -> Self {
        self.add(a.mul(b))
    }
    #[inline(always)]
    pub(crate) fn minus(self, a: Self, b: Self) -> Self {
        self.sub(a.mul(b))
    }
    #[inline(always)]
    pub(crate) fn sqrt(self) -> Self {
        Self(unsafe { _mm_sqrt_ps(self.0) })
    }
    #[inline(always)]
    pub(crate) fn lanes(self) -> [f32; 4] {
        let mut out = [0.0; 4];
        unsafe { _mm_storeu_ps(out.as_mut_ptr(), self.0) };
        out
    }
}

#[cfg(not(any(
    target_arch = "wasm32",
    target_arch = "aarch64",
    target_arch = "x86_64"
)))]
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
    pub(crate) fn div(self, other: Self) -> Self {
        Self(core::array::from_fn(|lane| self.0[lane] / other.0[lane]))
    }
    #[inline(always)]
    pub(crate) fn max(self, other: Self) -> Self {
        Self(core::array::from_fn(|lane| {
            if self.0[lane] > other.0[lane] {
                self.0[lane]
            } else {
                other.0[lane]
            }
        }))
    }
    #[inline(always)]
    pub(crate) fn abs(self) -> Self {
        Self(core::array::from_fn(|lane| {
            f32::from_bits(self.0[lane].to_bits() & 0x7fff_ffff)
        }))
    }
    #[inline(always)]
    pub(crate) fn min(self, other: Self) -> Self {
        Self(core::array::from_fn(|lane| {
            if self.0[lane] < other.0[lane] {
                self.0[lane]
            } else {
                other.0[lane]
            }
        }))
    }
    #[inline(always)]
    pub(crate) fn at_most(self, other: Self) -> Self {
        Self(core::array::from_fn(|lane| {
            if self.0[lane] <= other.0[lane] {
                1.0
            } else {
                0.0
            }
        }))
    }
    #[inline(always)]
    pub(crate) fn plus(self, a: Self, b: Self) -> Self {
        self.add(a.mul(b))
    }
    #[inline(always)]
    pub(crate) fn minus(self, a: Self, b: Self) -> Self {
        self.sub(a.mul(b))
    }
    #[inline(always)]
    pub(crate) fn sqrt(self) -> Self {
        Self(core::array::from_fn(|lane| {
            crate::math::sqrt(self.0[lane] as f64) as f32
        }))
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
