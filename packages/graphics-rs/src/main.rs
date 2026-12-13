use trimo_graphics::{primitive_svg, Frame, png::encode_rgba, raster::{Shape, Layer, parse_color, render_scene}};
fn run(args: &[String]) -> Option<()> {
    match args {
        [command, shape, color] if command == "shape" => { println!("{}",primitive_svg(shape,color)?); Some(()) }
        [command, shape, color, output] if command == "raster" => {
            let frame = Frame {offset_us:0,x:0.5,y:0.5,scale:1.,rotation:0.,opacity:1.};
            let layer = Layer {shape:Shape::parse(shape)?,color:parse_color(color)?,frames:&[frame]};
            let rgba = render_scene(512,512,&[layer],0)?;
            std::fs::write(output,encode_rgba(512,512,&rgba)?).ok()?; Some(())
        }
        _ => None,
    }
}
fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if run(&args).is_none() { eprintln!("usage: trimo-graphics shape <shape> '#rrggbb' | raster <shape> '#rrggbb' <output.png>"); std::process::exit(2); }
}
