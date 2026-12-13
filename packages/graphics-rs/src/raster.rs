use crate::{sample, Frame};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Shape { Rectangle, Ellipse, Triangle, Ring, Star }
impl Shape {
    pub fn parse(value: &str) -> Option<Self> {
        Some(match value { "rectangle" => Self::Rectangle, "ellipse" => Self::Ellipse, "triangle" => Self::Triangle, "ring" => Self::Ring, "star" => Self::Star, _ => return None })
    }
}

pub fn parse_color(color: &str) -> Option<[u8; 3]> {
    if color.len() != 7 || !color.starts_with('#') || !color[1..].bytes().all(|b| b.is_ascii_hexdigit()) { return None; }
    Some([u8::from_str_radix(&color[1..3],16).ok()?, u8::from_str_radix(&color[3..5],16).ok()?, u8::from_str_radix(&color[5..7],16).ok()?])
}

pub struct Layer<'a> { pub shape: Shape, pub color: [u8;3], pub frames: &'a [Frame] }
const TRIANGLE: [(f64,f64);3] = [(256.,16.),(496.,496.),(16.,496.)];
const STAR: [(f64,f64);10] = [(256.,16.),(312.,182.),(486.,182.),(346.,286.),(400.,454.),(256.,350.),(112.,454.),(166.,286.),(26.,182.),(200.,182.)];
fn polygon(points: &[(f64,f64)], x: f64, y: f64) -> bool {
    let mut inside = false;
    let mut previous = points[points.len()-1];
    for &current in points {
        if (current.1 > y) != (previous.1 > y) && x < (previous.0-current.0)*(y-current.1)/(previous.1-current.1)+current.0 { inside = !inside; }
        previous = current;
    }
    inside
}
fn covers(shape: Shape, x: f64, y: f64) -> bool {
    let dx = (x-256.).abs(); let dy = (y-256.).abs(); let r2 = dx*dx+dy*dy;
    match shape {
        Shape::Ellipse => r2 <= 240.*240.,
        Shape::Ring => r2 >= 180.*180. && r2 <= 240.*240.,
        Shape::Rectangle => dx <= 240. && dy <= 240. && (dx-208.).max(0.).powi(2)+(dy-208.).max(0.).powi(2) <= 32.*32.,
        Shape::Triangle => polygon(&TRIANGLE,x,y),
        Shape::Star => polygon(&STAR,x,y),
    }
}

/// Render into straight RGBA8, top-left origin. The scale is relative to canvas
/// width, matching Trimo's overlay transform; a positive turn is clockwise.
/// Each layer is independently sampled at time_us. No previous frame is needed.
pub fn render_scene(width: usize, height: usize, layers: &[Layer<'_>], time_us: u64) -> Option<Vec<u8>> {
    if width == 0 || height == 0 || width > 4096 || height > 4096 || layers.len() > 64 { return None; }
    let mut output = vec![0; width.checked_mul(height)?.checked_mul(4)?];
    for layer in layers {
        let frame = sample(layer.frames, time_us)?;
        if ![frame.x,frame.y,frame.scale,frame.rotation,frame.opacity].iter().all(|n| n.is_finite()) || frame.scale <= 0. || frame.scale > 4. || frame.opacity < 0. || frame.opacity > 1. { return None; }
        if frame.opacity == 0. { continue; }
        let side = frame.scale * width as f64;
        let (sin, cos) = frame.rotation.to_radians().sin_cos();
        let cx = frame.x * width as f64; let cy = frame.y * height as f64;
        let half = side * (sin.abs()+cos.abs())/2.;
        let x0 = ((cx-half).floor().max(0.) as usize).min(width);
        let y0 = ((cy-half).floor().max(0.) as usize).min(height);
        let x1 = ((cx+half).ceil().max(0.) as usize).min(width);
        let y1 = ((cy+half).ceil().max(0.) as usize).min(height);
        for y in y0..y1 { for x in x0..x1 {
            let mut hits = 0;
            for sy in [0.25,0.75] { for sx in [0.25,0.75] {
                let dx = x as f64+sx-cx; let dy = y as f64+sy-cy;
                let u = (cos*dx+sin*dy)*512./side+256.; let v = (-sin*dx+cos*dy)*512./side+256.;
                if covers(layer.shape,u,v) { hits+=1; }
            }}
            if hits == 0 { continue; }
            let alpha = frame.opacity * hits as f64/4.;
            let pixel = &mut output[(y*width+x)*4..(y*width+x)*4+4];
            let old = pixel[3] as f64/255.; let combined = alpha+old*(1.-alpha);
            for c in 0..3 { pixel[c] = ((layer.color[c] as f64*alpha+pixel[c] as f64*old*(1.-alpha))/combined).round() as u8; }
            pixel[3]=(combined*255.).round() as u8;
        }}
    }
    Some(output)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn raster_transparent_and_composite() {
        let a = Frame {offset_us:0,x:0.5,y:0.5,scale:1.,rotation:0.,opacity:1.};
        let b = Frame {opacity:0.5,..a};
        let layers = [Layer {shape:Shape::Ellipse,color:[255,0,0],frames:&[a]},Layer {shape:Shape::Rectangle,color:[0,0,255],frames:&[b]}];
        let rgba = render_scene(32,32,&layers,0).unwrap();
        assert_eq!(&rgba[..4],&[0,0,0,0]);
        assert_eq!(&rgba[(16*32+16)*4..(16*32+16)*4+4],&[128,0,128,255]);
        assert_eq!(rgba,render_scene(32,32,&layers,0).unwrap());
    }
}
