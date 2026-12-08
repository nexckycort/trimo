#[cfg(target_os = "android")]
mod libm {
    #[link(name = "m")]
    extern "C" {
        pub(super) fn sqrt(x: f64) -> f64;
        pub(super) fn floor(x: f64) -> f64;
    }
}

#[cfg(target_os = "android")]
#[inline(always)]
pub(crate) fn sqrt(x: f64) -> f64 {
    unsafe { libm::sqrt(x) }
}

#[cfg(target_os = "android")]
#[inline(always)]
pub(crate) fn floor(x: f64) -> f64 {
    unsafe { libm::floor(x) }
}

#[cfg(not(target_os = "android"))]
#[inline(always)]
pub(crate) fn sqrt(x: f64) -> f64 {
    x.sqrt()
}

#[cfg(not(target_os = "android"))]
#[inline(always)]
pub(crate) fn floor(x: f64) -> f64 {
    x.floor()
}
