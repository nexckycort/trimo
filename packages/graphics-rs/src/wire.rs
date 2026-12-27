use crate::shapes::{Geometry, Paint, MAX_PAINTS, MAX_POINTS};

pub const RECT: f64 = 1.;
pub const ELLIPSE: f64 = 2.;
pub const RING: f64 = 3.;
pub const POLYGON: f64 = 4.;
pub const POLYLINE: f64 = 5.;

struct Reader<'a> {
    values: &'a [f64],
    position: usize,
}

impl Reader<'_> {
    fn next(&mut self) -> Option<f64> {
        let value = *self.values.get(self.position)?;
        self.position += 1;
        Some(value)
    }

    fn numbers<const N: usize>(&mut self) -> Option<[f64; N]> {
        let mut out = [0.; N];
        for slot in &mut out {
            *slot = self.next()?;
        }
        Some(out)
    }

    fn count(&mut self) -> Option<usize> {
        let value = self.next()?;
        (value.fract() == 0. && (0. ..=MAX_POINTS as f64).contains(&value))
            .then_some(value as usize)
    }

    fn points(&mut self) -> Option<Vec<(f64, f64)>> {
        let count = self.count()?;
        (0..count)
            .map(|_| Some((self.next()?, self.next()?)))
            .collect()
    }

    fn color(&mut self) -> Option<[u8; 3]> {
        let [r, g, b] = self.numbers()?;
        let byte = |value: f64| {
            (value.fract() == 0. && (0. ..=255.).contains(&value)).then_some(value as u8)
        };
        Some([byte(r)?, byte(g)?, byte(b)?])
    }
}

/// Decode a flat list of numbers: per paint a kind, an RGB color and the kind's own geometry.
pub fn decode(values: &[f64]) -> Option<Vec<Paint>> {
    let mut reader = Reader {
        values,
        position: 0,
    };
    let mut paints = Vec::new();
    while reader.position < values.len() {
        if paints.len() == MAX_PAINTS {
            return None;
        }
        let kind = reader.next()?;
        let color = reader.color()?;
        let geometry = if kind == RECT {
            let [x, y, width, height, radius] = reader.numbers()?;
            Geometry::Rect {
                x,
                y,
                width,
                height,
                radius,
            }
        } else if kind == ELLIPSE {
            let [cx, cy, rx, ry] = reader.numbers()?;
            Geometry::Ellipse { cx, cy, rx, ry }
        } else if kind == RING {
            let [cx, cy, rx, ry, width] = reader.numbers()?;
            Geometry::Ring {
                cx,
                cy,
                rx,
                ry,
                width,
            }
        } else if kind == POLYGON {
            Geometry::Polygon(reader.points()?)
        } else if kind == POLYLINE {
            let [width] = reader.numbers()?;
            Geometry::Polyline {
                points: reader.points()?,
                width,
            }
        } else {
            return None;
        };
        paints.push(Paint { color, geometry });
    }
    Some(paints)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_every_kind_in_order() {
        let values = [
            RECT, 1., 2., 3., 4., 5., 6., 7., 2., ELLIPSE, 0., 0., 0., 8., 8., 4., 4., RING, 1.,
            2., 3., 6., 7., 8., 9., 2., POLYGON, 4., 5., 6., 3., 0., 0., 5., 0., 5., 5., POLYLINE,
            9., 9., 9., 3., 2., 0., 0., 5., 5.,
        ];
        let paints = decode(&values).unwrap();
        assert_eq!(paints.len(), 5);
        assert_eq!(paints[0].color, [1, 2, 3]);
        assert_eq!(
            paints[0].geometry,
            Geometry::Rect {
                x: 4.,
                y: 5.,
                width: 6.,
                height: 7.,
                radius: 2.
            }
        );
        assert_eq!(
            paints[1].geometry,
            Geometry::Ellipse {
                cx: 8.,
                cy: 8.,
                rx: 4.,
                ry: 4.
            }
        );
        assert_eq!(
            paints[2].geometry,
            Geometry::Ring {
                cx: 6.,
                cy: 7.,
                rx: 8.,
                ry: 9.,
                width: 2.
            }
        );
        assert_eq!(
            paints[3].geometry,
            Geometry::Polygon(vec![(0., 0.), (5., 0.), (5., 5.)])
        );
        assert_eq!(
            paints[4].geometry,
            Geometry::Polyline {
                points: vec![(0., 0.), (5., 5.)],
                width: 3.
            }
        );
    }

    #[test]
    fn rejects_truncated_unknown_or_out_of_range_input() {
        assert!(decode(&[RECT, 1., 2., 3., 4.]).is_none());
        assert!(decode(&[99., 0., 0., 0.]).is_none());
        assert!(decode(&[ELLIPSE, 256., 0., 0., 1., 1., 1., 1.]).is_none());
        assert!(decode(&[ELLIPSE, 0.5, 0., 0., 1., 1., 1., 1.]).is_none());
        assert!(decode(&[POLYGON, 0., 0., 0., 2000.]).is_none());
        assert_eq!(decode(&[]).unwrap().len(), 0);
    }
}
