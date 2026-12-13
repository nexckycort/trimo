//! Portable vector geometry and deterministic transform sampling; no codecs or I/O.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Frame {
    pub offset_us: u64,
    pub x: f64,
    pub y: f64,
    pub scale: f64,
    pub rotation: f64,
    pub opacity: f64,
}

pub fn sample(frames: &[Frame], time_us: u64) -> Option<Frame> {
    let first = *frames.first()?;
    if frames.windows(2).any(|w| w[0].offset_us >= w[1].offset_us) { return None; }
    if time_us <= first.offset_us { return Some(first); }
    let last = *frames.last()?;
    if time_us >= last.offset_us { return Some(last); }
    let right = frames.partition_point(|f| f.offset_us < time_us);
    let (a, b) = (frames[right - 1], frames[right]);
    if time_us == b.offset_us { return Some(b); }
    let t = (time_us - a.offset_us) as f64 / (b.offset_us - a.offset_us) as f64;
    let lerp = |x: f64, y: f64| x + (y - x) * t;
    let wrap = |angle: f64| if angle > 180.0 { angle - 360.0 } else if angle < -180.0 { angle + 360.0 } else { angle };
    let turn = wrap(b.rotation - a.rotation);
    Some(Frame { offset_us: time_us, x: lerp(a.x,b.x), y: lerp(a.y,b.y), scale: lerp(a.scale,b.scale), rotation: wrap(a.rotation + turn*t), opacity: lerp(a.opacity,b.opacity) })
}

pub fn primitive_svg(shape: &str, color: &str) -> Option<String> {
    if color.len() != 7 || !color.starts_with('#') || !color[1..].bytes().all(|b| b.is_ascii_hexdigit()) { return None; }
    let body = match shape {
        "rectangle" => format!(r#"<rect x="16" y="16" width="480" height="480" rx="32" fill="{color}"/>"#),
        "ellipse" => format!(r#"<ellipse cx="256" cy="256" rx="240" ry="240" fill="{color}"/>"#),
        "triangle" => format!(r#"<polygon points="256,16 496,496 16,496" fill="{color}"/>"#),
        "ring" => format!(r#"<circle cx="256" cy="256" r="210" fill="none" stroke="{color}" stroke-width="60"/>"#),
        "star" => format!(r#"<polygon points="256,16 312,182 486,182 346,286 400,454 256,350 112,454 166,286 26,182 200,182" fill="{color}"/>"#),
        _ => return None,
    };
    Some(format!(r#"<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">{body}</svg>"#))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn geometry() {
        for s in ["rectangle", "ellipse", "triangle", "ring", "star"] { assert!(primitive_svg(s,"#abcdef").unwrap().ends_with("</svg>")); }
        assert!(primitive_svg("rectangle","<script>").is_none());
        assert!(primitive_svg("unknown","#ffffff").is_none());
    }
    #[test]
    fn deterministic_sample() {
        let a = Frame { offset_us: 0, x: 0., y: 0., scale: 1., rotation: 170., opacity: 0. };
        let b = Frame { offset_us: 100, x: 1., rotation: -170., opacity: 1., ..a };
        assert_eq!(sample(&[a,b], 50).unwrap().rotation,180.);
        assert_eq!(sample(&[a,b], 50).unwrap().x,0.5);
        assert_eq!(sample(&[a,b], 200),Some(b));
        assert!(sample(&[b,a],50).is_none());
    }
}

pub mod raster;
pub mod png;
