pub const MAX_SIDE: usize = 4096;
pub const MAX_PAINTS: usize = 512;
pub const MAX_POINTS: usize = 1024;

#[derive(Clone, Debug, PartialEq)]
pub enum Geometry {
    Rect {
        x: f64,
        y: f64,
        width: f64,
        height: f64,
        radius: f64,
    },
    Ellipse {
        cx: f64,
        cy: f64,
        rx: f64,
        ry: f64,
    },
    Ring {
        cx: f64,
        cy: f64,
        rx: f64,
        ry: f64,
        width: f64,
    },
    Polygon(Vec<(f64, f64)>),
    Polyline {
        points: Vec<(f64, f64)>,
        width: f64,
    },
}

#[derive(Clone, Debug, PartialEq)]
pub struct Paint {
    pub color: [u8; 3],
    pub geometry: Geometry,
}

const GRID: usize = 4;
const HALF_DIAGONAL: f64 = 0.7072;

impl Geometry {
    /// A conservative signed distance: negative inside, never larger in magnitude than the true distance.
    fn distance(&self, x: f64, y: f64) -> f64 {
        match self {
            Geometry::Rect {
                x: left,
                y: top,
                width,
                height,
                radius,
            } => {
                let radius = radius.clamp(0., width.min(*height) / 2.);
                let qx = (x - left - width / 2.).abs() - width / 2. + radius;
                let qy = (y - top - height / 2.).abs() - height / 2. + radius;
                qx.max(0.).hypot(qy.max(0.)) + qx.max(qy).min(0.) - radius
            }
            Geometry::Ellipse { cx, cy, rx, ry } => ellipse_level(x, y, *cx, *cy, *rx, *ry),
            Geometry::Ring {
                cx,
                cy,
                rx,
                ry,
                width,
            } => ellipse_level(x, y, *cx, *cy, *rx, *ry).abs() - width / 2.,
            Geometry::Polygon(points) => {
                let edges = segments(points, true);
                let nearest = edges
                    .map(|(a, b)| segment_distance(x, y, a, b))
                    .fold(f64::INFINITY, f64::min);
                if contains_even_odd(points, x, y) {
                    -nearest
                } else {
                    nearest
                }
            }
            Geometry::Polyline { points, width } => {
                let nearest = if points.len() == 1 {
                    (x - points[0].0).hypot(y - points[0].1)
                } else {
                    segments(points, false)
                        .map(|(a, b)| segment_distance(x, y, a, b))
                        .fold(f64::INFINITY, f64::min)
                };
                nearest - width / 2.
            }
        }
    }

    fn bounds(&self) -> (f64, f64, f64, f64) {
        match self {
            Geometry::Rect {
                x,
                y,
                width,
                height,
                ..
            } => (*x, *y, x + width, y + height),
            Geometry::Ellipse { cx, cy, rx, ry } => (cx - rx, cy - ry, cx + rx, cy + ry),
            Geometry::Ring {
                cx,
                cy,
                rx,
                ry,
                width,
            } => {
                let reach = width / 2.;
                (
                    cx - rx - reach,
                    cy - ry - reach,
                    cx + rx + reach,
                    cy + ry + reach,
                )
            }
            Geometry::Polygon(points) => extent(points, 0.),
            Geometry::Polyline { points, width } => extent(points, width / 2.),
        }
    }

    fn valid(&self) -> bool {
        let finite = |values: &[f64]| values.iter().all(|value| value.is_finite());
        match self {
            Geometry::Rect {
                x,
                y,
                width,
                height,
                radius,
            } => finite(&[*x, *y, *width, *height, *radius]) && *width > 0. && *height > 0.,
            Geometry::Ellipse { cx, cy, rx, ry } => {
                finite(&[*cx, *cy, *rx, *ry]) && *rx > 0. && *ry > 0.
            }
            Geometry::Ring {
                cx,
                cy,
                rx,
                ry,
                width,
            } => finite(&[*cx, *cy, *rx, *ry, *width]) && *rx > 0. && *ry > 0. && *width > 0.,
            Geometry::Polygon(points) => {
                points.len() >= 3
                    && points.len() <= MAX_POINTS
                    && points.iter().all(|p| finite(&[p.0, p.1]))
            }
            Geometry::Polyline { points, width } => {
                !points.is_empty()
                    && points.len() <= MAX_POINTS
                    && points.iter().all(|p| finite(&[p.0, p.1]))
                    && width.is_finite()
                    && *width > 0.
            }
        }
    }
}

fn ellipse_level(x: f64, y: f64, cx: f64, cy: f64, rx: f64, ry: f64) -> f64 {
    (((x - cx) / rx).hypot((y - cy) / ry) - 1.) * rx.min(ry)
}

fn extent(points: &[(f64, f64)], reach: f64) -> (f64, f64, f64, f64) {
    points.iter().fold(
        (
            f64::INFINITY,
            f64::INFINITY,
            f64::NEG_INFINITY,
            f64::NEG_INFINITY,
        ),
        |(x0, y0, x1, y1), p| {
            (
                x0.min(p.0 - reach),
                y0.min(p.1 - reach),
                x1.max(p.0 + reach),
                y1.max(p.1 + reach),
            )
        },
    )
}

fn segments(
    points: &[(f64, f64)],
    closed: bool,
) -> impl Iterator<Item = ((f64, f64), (f64, f64))> + '_ {
    let wrap = closed.then(|| (points[points.len() - 1], points[0]));
    points.windows(2).map(|pair| (pair[0], pair[1])).chain(wrap)
}

fn segment_distance(x: f64, y: f64, a: (f64, f64), b: (f64, f64)) -> f64 {
    let (dx, dy) = (b.0 - a.0, b.1 - a.1);
    let length = dx * dx + dy * dy;
    let t = if length == 0. {
        0.
    } else {
        (((x - a.0) * dx + (y - a.1) * dy) / length).clamp(0., 1.)
    };
    (x - a.0 - t * dx).hypot(y - a.1 - t * dy)
}

fn contains_even_odd(points: &[(f64, f64)], x: f64, y: f64) -> bool {
    segments(points, true).fold(false, |inside, (previous, current)| {
        if (current.1 > y) != (previous.1 > y)
            && x < (previous.0 - current.0) * (y - current.1) / (previous.1 - current.1) + current.0
        {
            !inside
        } else {
            inside
        }
    })
}

fn coverage(geometry: &Geometry, x: usize, y: usize) -> f64 {
    let center = geometry.distance(x as f64 + 0.5, y as f64 + 0.5);
    if center >= HALF_DIAGONAL {
        return 0.;
    }
    if center <= -HALF_DIAGONAL {
        return 1.;
    }
    let step = 1. / GRID as f64;
    let hits = (0..GRID * GRID)
        .filter(|index| {
            let sx = x as f64 + ((index % GRID) as f64 + 0.5) * step;
            let sy = y as f64 + ((index / GRID) as f64 + 0.5) * step;
            geometry.distance(sx, sy) <= 0.
        })
        .count();
    hits as f64 / (GRID * GRID) as f64
}

/// Straight-alpha RGBA8, top-left origin, with paints composited source-over in order.
pub fn rasterize(width: usize, height: usize, paints: &[Paint]) -> Option<Vec<u8>> {
    if width == 0
        || height == 0
        || width > MAX_SIDE
        || height > MAX_SIDE
        || paints.len() > MAX_PAINTS
        || !paints.iter().all(|paint| paint.geometry.valid())
    {
        return None;
    }
    let mut premultiplied = vec![0f32; width.checked_mul(height)?.checked_mul(4)?];
    for paint in paints {
        let (left, top, right, bottom) = paint.geometry.bounds();
        let x0 = left.floor().max(0.) as usize;
        let y0 = top.floor().max(0.) as usize;
        let x1 = (right.ceil().max(0.) as usize).min(width);
        let y1 = (bottom.ceil().max(0.) as usize).min(height);
        for y in y0..y1 {
            for x in x0..x1 {
                let alpha = coverage(&paint.geometry, x, y) as f32;
                if alpha == 0. {
                    continue;
                }
                let pixel = &mut premultiplied[(y * width + x) * 4..][..4];
                for (value, color) in pixel.iter_mut().zip(paint.color) {
                    *value = color as f32 / 255. * alpha + *value * (1. - alpha);
                }
                pixel[3] = alpha + pixel[3] * (1. - alpha);
            }
        }
    }
    Some(
        premultiplied
            .chunks_exact(4)
            .flat_map(|pixel| {
                let alpha = pixel[3];
                let channel = |value: f32| {
                    if alpha == 0. {
                        0
                    } else {
                        (value / alpha * 255.).round().clamp(0., 255.) as u8
                    }
                };
                [
                    channel(pixel[0]),
                    channel(pixel[1]),
                    channel(pixel[2]),
                    (alpha * 255.).round() as u8,
                ]
            })
            .collect(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pixel(rgba: &[u8], width: usize, x: usize, y: usize) -> [u8; 4] {
        rgba[(y * width + x) * 4..][..4].try_into().unwrap()
    }

    #[test]
    fn rounded_rect_is_transparent_outside_and_opaque_inside() {
        let paints = [Paint {
            color: [255, 0, 0],
            geometry: Geometry::Rect {
                x: 4.,
                y: 4.,
                width: 24.,
                height: 24.,
                radius: 8.,
            },
        }];
        let rgba = rasterize(32, 32, &paints).unwrap();
        assert_eq!(pixel(&rgba, 32, 0, 0), [0, 0, 0, 0]);
        assert_eq!(pixel(&rgba, 32, 4, 4), [0, 0, 0, 0]);
        assert_eq!(pixel(&rgba, 32, 16, 16), [255, 0, 0, 255]);
    }

    #[test]
    fn edges_are_antialiased() {
        let paints = [Paint {
            color: [0, 255, 0],
            geometry: Geometry::Ellipse {
                cx: 16.,
                cy: 16.,
                rx: 10.5,
                ry: 10.5,
            },
        }];
        let rgba = rasterize(32, 32, &paints).unwrap();
        let edge = pixel(&rgba, 32, 26, 16);
        assert_eq!(edge[..3], [0, 255, 0]);
        assert!(edge[3] > 0 && edge[3] < 255);
    }

    #[test]
    fn ring_leaves_its_center_clear() {
        let paints = [Paint {
            color: [0, 0, 255],
            geometry: Geometry::Ring {
                cx: 16.,
                cy: 16.,
                rx: 10.,
                ry: 10.,
                width: 4.,
            },
        }];
        let rgba = rasterize(32, 32, &paints).unwrap();
        assert_eq!(pixel(&rgba, 32, 16, 16)[3], 0);
        assert_eq!(pixel(&rgba, 32, 26, 16), [0, 0, 255, 255]);
    }

    #[test]
    fn polygon_fills_by_even_odd() {
        let paints = [Paint {
            color: [9, 9, 9],
            geometry: Geometry::Polygon(vec![(2., 2.), (30., 2.), (16., 30.)]),
        }];
        let rgba = rasterize(32, 32, &paints).unwrap();
        assert_eq!(pixel(&rgba, 32, 16, 8)[3], 255);
        assert_eq!(pixel(&rgba, 32, 2, 28)[3], 0);
    }

    #[test]
    fn polygon_traced_twice_has_an_empty_center() {
        let square = [(4., 4.), (28., 4.), (28., 28.), (4., 28.)];
        let paints = [Paint {
            color: [1, 2, 3],
            geometry: Geometry::Polygon(square.repeat(2)),
        }];
        let rgba = rasterize(32, 32, &paints).unwrap();
        assert_eq!(pixel(&rgba, 32, 16, 16)[3], 0);
    }

    #[test]
    fn polyline_has_round_caps_and_joins() {
        let paints = [Paint {
            color: [1, 2, 3],
            geometry: Geometry::Polyline {
                points: vec![(8., 16.), (24., 16.), (24., 4.)],
                width: 6.,
            },
        }];
        let rgba = rasterize(32, 32, &paints).unwrap();
        assert_eq!(pixel(&rgba, 32, 16, 16), [1, 2, 3, 255]);
        assert_eq!(pixel(&rgba, 32, 24, 10), [1, 2, 3, 255]);
        assert!(pixel(&rgba, 32, 6, 16)[3] > 0);
        assert_eq!(pixel(&rgba, 32, 16, 4)[3], 0);
    }

    #[test]
    fn later_paints_cover_earlier_ones() {
        let paints = [
            Paint {
                color: [255, 255, 255],
                geometry: Geometry::Ellipse {
                    cx: 16.,
                    cy: 16.,
                    rx: 12.,
                    ry: 12.,
                },
            },
            Paint {
                color: [0, 0, 0],
                geometry: Geometry::Ellipse {
                    cx: 16.,
                    cy: 16.,
                    rx: 6.,
                    ry: 6.,
                },
            },
        ];
        let rgba = rasterize(32, 32, &paints).unwrap();
        assert_eq!(pixel(&rgba, 32, 16, 16), [0, 0, 0, 255]);
        assert_eq!(pixel(&rgba, 32, 16, 6), [255, 255, 255, 255]);
        assert_eq!(rgba, rasterize(32, 32, &paints).unwrap());
    }

    #[test]
    fn rejects_unbounded_or_degenerate_input() {
        let bar = |width| Paint {
            color: [0, 0, 0],
            geometry: Geometry::Rect {
                x: 0.,
                y: 0.,
                width,
                height: 1.,
                radius: 0.,
            },
        };
        assert!(rasterize(0, 8, &[]).is_none());
        assert!(rasterize(MAX_SIDE + 1, 8, &[]).is_none());
        assert!(rasterize(8, 8, &[bar(f64::NAN)]).is_none());
        assert!(rasterize(8, 8, &[bar(-1.)]).is_none());
        assert!(rasterize(8, 8, &vec![bar(1.); MAX_PAINTS + 1]).is_none());
    }
}
