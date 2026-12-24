use std::f64::consts::TAU;

const POINT_STRIDE: usize = 5;
const LAYER_HEADER: usize = 10;
const MAX_POINTS: usize = 4096;
const MAX_LAYERS: usize = 16;
const RGB24: f64 = 0xFFFFFF as f64;

#[derive(Clone, Copy)]
struct Point {
    x: f64,
    y: f64,
    local: f64,
    global: f64,
    ink: Option<Color>,
}

#[derive(Clone, Copy, Default)]
struct Color([f64; 3]);

impl Color {
    fn from_rgb(rgb: u32) -> Self {
        Self([16, 8, 0].map(|shift| ((rgb >> shift) & 255) as f64 / 255.0))
    }

    fn rgb(self) -> u32 {
        self.0.into_iter().fold(0, |packed, channel| {
            (packed << 8) | (unit(channel) * 255.0).round() as u32
        })
    }

    fn mix(self, next: Self, weight: f64) -> Self {
        Self(std::array::from_fn(|i| {
            self.0[i] + (next.0[i] - self.0[i]) * weight
        }))
    }

    fn dim(self, factor: f64) -> Self {
        Self(self.0.map(|channel| channel * factor))
    }

    fn blend(self, layer: Self, opacity: f64, blend: u32) -> Self {
        let combined = Self(std::array::from_fn(|i| match blend {
            1 => unit(self.0[i] + layer.0[i]),
            2 => 1.0 - (1.0 - self.0[i]) * (1.0 - layer.0[i]),
            _ => layer.0[i],
        }));
        self.mix(combined, opacity)
    }
}

#[derive(Clone, Copy)]
struct Layer<'a> {
    effect: u32,
    a: Color,
    b: Color,
    time: f64,
    cos: f64,
    sin: f64,
    opacity: f64,
    blend: u32,
    width: f64,
    scale: f64,
    global_path: bool,
    relay: Option<f64>,
    mask: &'a [f64],
}

fn unit(x: f64) -> f64 {
    x.clamp(0.0, 1.0)
}

fn range(x: f64, min: f64, max: f64) -> bool {
    (min..=max).contains(&x)
}

fn integer(x: f64, max: f64) -> bool {
    range(x, 0.0, max) && x.fract() == 0.0
}

fn smooth(x: f64) -> f64 {
    let x = unit(x);
    x * x * (3.0 - 2.0 * x)
}

fn pulse(phase: f64) -> f64 {
    0.5 - 0.5 * (phase.rem_euclid(1.0) * TAU).cos()
}

fn point(raw: &[f64]) -> Result<Point, String> {
    let [x, y, local, global, ink] = raw else {
        unreachable!("scene points have a fixed stride");
    };
    // Support points far outside the viewport while keeping effect math finite.
    if !range(*x, -1_000_000.0, 1_000_000.0)
        || !range(*y, -1_000_000.0, 1_000_000.0)
        || !range(*local, 0.0, 1.0)
        || !range(*global, 0.0, 1.0)
        || (*ink != -1.0 && !integer(*ink, RGB24))
    {
        return Err("invalid scene point".into());
    }

    Ok(Point {
        x: *x,
        y: *y,
        local: *local,
        global: *global,
        ink: (*ink >= 0.0).then(|| Color::from_rgb(*ink as u32)),
    })
}

fn layer(raw: &[f64], seconds: f64) -> Result<Layer<'_>, String> {
    let [effect, a, b, speed, angle, opacity, blend, width, scale, path, mask @ ..] = raw else {
        unreachable!("effect layers contain a fixed header");
    };
    if !integer(*effect, 24.0)
        || !integer(*a, RGB24)
        || !integer(*b, RGB24)
        || !range(*speed, 0.1, 5.0)
        || !range(*angle, -360.0, 360.0)
        || !range(*opacity, 0.0, 1.0)
        || !integer(*blend, 2.0)
        || !range(*width, 0.02, 1.0)
        || !range(*scale, 0.25, 10.0)
        || !integer(*path, 2.0)
        // A relay entry is zero for excluded LEDs, otherwise 1 + normalized route position.
        || mask.iter().any(|&value| {
            if *path == 2.0 {
                value != 0.0 && !range(value, 1.0, 2.0)
            } else {
                !integer(value, 1.0)
            }
        })
    {
        return Err("invalid effect layer".into());
    }

    let (sin, cos) = angle.to_radians().sin_cos();
    Ok(Layer {
        effect: *effect as u32,
        a: Color::from_rgb(*a as u32),
        b: Color::from_rgb(*b as u32),
        time: seconds * speed,
        cos,
        sin,
        opacity: *opacity,
        blend: *blend as u32,
        width: *width,
        scale: *scale,
        global_path: *path == 1.0,
        relay: (*path == 2.0).then_some(0.0),
        mask,
    })
}

impl Layer<'_> {
    fn sample(&self, point: Point) -> Color {
        let x = point.x - 0.5;
        let y = point.y - 0.5;
        let along = x * self.cos + y * self.sin;
        let across = -x * self.sin + y * self.cos;
        let position = if let Some(p) = self.relay {
            p
        } else if self.global_path {
            point.global
        } else {
            point.local
        };
        // Reverse LED order for directions spanning the leftward half plane.
        let path = if self.cos < -1e-9 {
            1.0 - position
        } else {
            position
        };
        let time = self.time;
        let phase = (path * self.scale - time).rem_euclid(1.0);

        match self.effect {
            0 => self.a,
            1 => self.a.mix(self.b, pulse(along * self.scale - time)),
            2 => self.a.dim(0.10 + 0.90 * pulse(time * 0.5)),
            3 => {
                let tail = (time - path * self.scale).rem_euclid(1.0);
                self.b.dim(0.08).mix(self.a, 1.0 - smooth(tail / self.width))
            }
            4 => {
                let distance = x.hypot(y);
                let wave = (distance * self.scale - time).rem_euclid(1.0);
                self.a
                    .mix(self.b, smooth(wave.min(1.0 - wave) / self.width))
                    .dim(1.0 - 0.55 * smooth(distance))
            }
            5 => {
                let bottom = smooth(along + 0.5);
                let flicker = pulse(across * 1.8 * self.scale + time * 1.5)
                    * pulse(across * 2.7 * self.scale - time * 2.3 + bottom);
                let heat = unit(bottom * 0.8 + flicker * 0.28);
                self.b.mix(self.a, heat).dim(0.12 + 0.88 * heat)
            }
            6 => {
                // Synthetic spectrum with bass and higher frequency bands.
                let band = (unit(along + 0.5) * 7.99).floor();
                let energy = 0.12
                    + 0.51 * pulse(time * 1.6 + band * 0.13)
                    + 0.26 * pulse(time * 2.3 + band * 0.28);
                let height = unit(0.5 - across);
                let light = 1.0 - smooth((height - energy) / self.width);
                self.a.mix(self.b, height).dim(0.08 + 0.92 * light)
            }
            7 => {
                // Animate two colors across a synthetic scene.
                let first = pulse(along * self.scale * 0.58 + time * 0.25);
                let second = pulse(across * self.scale * 0.44 - time * 0.32);
                self.a.mix(self.b, (first + second) * 0.5)
            }
            8 => {
                let light = 1.0 - smooth(phase.min(1.0 - phase) / (self.width * 0.5));
                self.b.dim(0.10).mix(self.a, light)
            }
            9 => {
                let span = self.width * 0.25;
                let first = 1.0 - smooth(phase.min(1.0 - phase) / span);
                let second = 1.0 - smooth((phase - 0.5).abs() / span);
                self.a.dim(0.05).mix(self.a, first).mix(self.b, second)
            }
            10 => {
                let curl = pulse(along * self.scale * 0.6 + time * 0.13);
                let curtain = pulse(across * self.scale * 1.4 - time * 0.35 + curl * 0.6);
                self.a.mix(self.b, curl).dim(0.24 + 0.76 * curtain)
            }
            11 => {
                let sweep = 1.0 - ((time * 0.8).rem_euclid(2.0) - 1.0).abs();
                let light = 1.0 - smooth((path - sweep).abs() / self.width);
                self.b.dim(0.05).mix(self.a, light)
            }
            12 => {
                let grain = path * 113.9 + along * 8.23;
                let sparkle = pulse(grain + time).powi(12) * pulse(grain * 0.539 - time * 0.47);
                self.b.dim(0.13).mix(self.a, sparkle)
            }
            13 => {
                let hue = along * self.scale - time;
                Color([0.0, 2.0 / 3.0, 1.0 / 3.0].map(|offset| {
                    unit((6.0 * (hue + offset).rem_euclid(1.0) - 3.0).abs() - 1.0)
                }))
            }
            // Path effects follow calibrated LED order, including mirrored branches.
            14 => {
                let step = (path * self.scale * 12.0).floor().rem_euclid(12.0);
                let head = (time * 12.0).floor().rem_euclid(12.0);
                self.b.dim(0.12).mix(self.a, if step == head {1.0} else {0.0})
            }
            15 => {
                let fill = time.rem_euclid(1.0);
                let v = smooth((fill - (path*self.scale).rem_euclid(1.0)) / (self.width*0.2) + 0.5);
                self.b.mix(self.a, if time.rem_euclid(2.0)<1.0 {v} else {1.0-v})
            }
            16 => self.b.mix(self.a, pulse(path*self.scale-time)*0.5 + pulse(path*self.scale+time)*0.5),
            17 => self.b.mix(self.a, pulse(phase).powf(1.0/self.width)),
            18 => {
                let gap = 0.48*pulse(time);
                let d = (path-0.5).abs();
                let light = 1.0-smooth((d-gap).abs()/(self.width*0.5));
                self.a.mix(self.b,smooth(path)).dim(0.05+0.95*light)
            }
            19 => self.b.mix(self.a,smooth((pulse(time)-(path-0.5).abs()*2.0)/self.width+0.5)),
            20 => {
                let depth = (path*3.0*self.scale-time).rem_euclid(1.0);
                self.a.mix(self.b,depth).dim((1.0-depth).powf(0.5/self.width))
            }
            21 => {
                let tail=(time-path*self.scale).rem_euclid(1.0);
                self.b.dim(0.12).mix(self.a, if tail<self.width {1.0} else {0.0})
            }
            22 => self.b.mix(self.a,pulse(path*self.scale*3.0-time).powf(1.0/self.width)),
            23 => {
                // Seed each burst by its cycle, so scrubbing recreates the same shower.
                let mut color = self.b.dim(0.035);
                for i in 0..3 {
                    let t = time * (0.7 + 0.17 * i as f64) + 0.33 * i as f64;
                    let seed = ((t.floor() + i as f64 * 71.0) * 12.9898).sin() * 43758.5453;
                    let tail = (t + seed.fract() - path * self.scale).rem_euclid(1.0);
                    let brightness = (1.0 - smooth(tail / self.width)) * (std::f64::consts::PI * t.fract()).sin();
                    color = color.mix(self.a.mix(self.b, seed.fract().abs()), brightness);
                }
                color
            }
            24 => {
                let back = (time + path * self.scale).rem_euclid(1.0);
                self.a.dim(0.04)
                    .mix(self.a, 1.0 - smooth((1.0 - phase).rem_euclid(1.0) / self.width))
                    .mix(self.b, 1.0 - smooth(back / self.width))
            }
            _ => unreachable!("validated effect id"),
        }
    }
}

fn apply_event(color: Color, point: Point, seconds: f64, event: u32, progress: f64) -> Color {
    let edge = |position: f64| smooth((progress * 1.25 - unit(position)) / 0.25);
    match event {
        0 => color,
        1 => color.dim(edge(point.y)),
        2 => color.dim(1.0 - edge(1.0 - point.y)),
        3 => Color([0.04, 0.20, 0.53]).dim(0.05 + pulse(seconds * 0.25) * 0.34),
        4 => color.dim(edge(point.x)),
        5 => Color::default(),
        _ => unreachable!("validated power event"),
    }
}

/// Render one frame of a virtual scene. Each point contains x, y, its position
/// in the local and global LED order, and overlaid RGB24 ink or -1. Each layer
/// contains a 10-value header and one mask value per point. Layers go from
/// background to foreground. Global brightness is applied by the output driver.
pub fn render_scene(
    points: &[f64],
    layers: &[f64],
    seconds: f64,
    event: u32,
    progress: f64,
) -> Result<Vec<u32>, String> {
    render_timed(points, layers, seconds, event, progress, &[])
}

/// Optional layer-major controls per point: integrated phase, two colors and opacity.
pub fn render_timed(
    points: &[f64], layers: &[f64], seconds: f64, event: u32,
    progress: f64, controls: &[f64],
) -> Result<Vec<u32>, String> {
    let count = points.len() / POINT_STRIDE;
    let layer_stride = LAYER_HEADER + count;
    if count > MAX_POINTS
        || points.len() % POINT_STRIDE != 0
        || layers.len() % layer_stride != 0
        || layers.len() / layer_stride > MAX_LAYERS
        || !range(seconds, 0.0, f64::MAX / 64.0)
        || event > 5
        || !range(progress, 0.0, 1.0)
    {
        return Err("invalid scene dimensions or time".into());
    }

    if !controls.is_empty() && (controls.len() != count * (layers.len() / layer_stride) * 4
        || controls.chunks_exact(4).any(|v| !range(v[0], 0.0, 1000.0)
            || !integer(v[1], RGB24) || !integer(v[2], RGB24) || !range(v[3], 0.0, 1.0))) {
        return Err("invalid timeline controls".into());
    }

    let points: Vec<Point> = points
        .chunks_exact(POINT_STRIDE)
        .map(point)
        .collect::<Result<_, _>>()?;
    let layers: Vec<Layer<'_>> = layers
        .chunks_exact(layer_stride)
        .map(|raw| layer(raw, seconds))
        .collect::<Result<_, _>>()?;

    Ok(points
        .into_iter()
        .enumerate()
        .map(|(index, point)| {
            let color = point.ink.unwrap_or_else(|| {
                layers
                    .iter()
                    .enumerate()
                    .filter(|(_, layer)| layer.mask[index] > 0.0)
                    .map(|(i, layer)| {
                        let mut current = *layer;
                        if current.relay.is_some() {
                            current.relay = Some(layer.mask[index] - 1.0);
                        }
                        if !controls.is_empty() {
                            let offset = (i * count + index) * 4;
                            current.time = controls[offset];
                            current.a = Color::from_rgb(controls[offset + 1] as u32);
                            current.b = Color::from_rgb(controls[offset + 2] as u32);
                            current.opacity = controls[offset + 3];
                        }
                        current
                    })
                    .filter(|layer| layer.opacity > 0.0)
                    .fold(Color::default(), |color, layer| {
                        color.blend(layer.sample(point), layer.opacity, layer.blend)
                    })
            });
            apply_event(color, point, seconds, event, progress).rgb()
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    const POINTS: [f64; 15] = [
        0.0, 0.0, 0.25, 0.75, -1.0,
        0.5, 0.5, 0.75, 0.25, -1.0,
        1.0, 1.0, 0.5, 0.5, -1.0,
    ];

    fn basic(effect: u32, a: u32, b: u32) -> [f64; 13] {
        [
            effect.into(), a.into(), b.into(), 1.0, 0.0, 1.0, 0.0, 0.3, 1.0, 0.0,
            1.0, 1.0, 1.0,
        ]
    }

    fn frame(layer: &[f64], seconds: f64) -> Vec<u32> {
        render_scene(&POINTS, layer, seconds, 0, 0.0).unwrap()
    }

    #[test]
    fn blends_masked_layers_bottom_to_top_and_preserves_manual_ink() {
        let base = basic(0, 0x804000, 0);
        let mut top = basic(0, 0x4080ff, 0);
        top[11] = 0.0;
        top[5] = 0.5;
        let mut points = POINTS;
        points[14] = 0x112233 as f64;

        for (mode, combined) in [(0, 0x606080), (1, 0xa08080), (2, 0x907080)] {
            top[6] = mode as f64;
            let layers = [base, top].concat();
            assert_eq!(
                render_scene(&points, &layers, 0.0, 0, 0.0).unwrap(),
                [combined, 0x804000, 0x112233],
            );
        }
    }

    #[test]
    fn chase_uses_led_order_forward_reversed_and_across_fans() {
        let mut chase = basic(8, 0xff0000, 0);
        assert_eq!(frame(&chase, 0.25), [0xff0000, 0, 0]);
        assert_eq!(frame(&chase, 0.75), [0, 0xff0000, 0]);
        chase[4] = 180.0;
        assert_eq!(frame(&chase, 0.25), [0, 0xff0000, 0]);
        chase[4] = 0.0;
        chase[9] = 1.0;
        assert_eq!(frame(&chase, 0.25), [0, 0xff0000, 0]);
    }

    #[test]
    fn boot_shutdown_wake_and_sleep_apply_after_color_compositing() {
        let layer = basic(0, 0xffffff, 0);
        let power = |event, progress| render_scene(&POINTS, &layer, 0.0, event, progress).unwrap();
        assert_eq!(power(1, 0.0), [0; 3]);
        assert_eq!(power(1, 0.5), [0xffffff, 0x808080, 0]);
        assert_eq!(power(1, 1.0), [0xffffff; 3]);
        assert_eq!(power(2, 0.0), [0xffffff; 3]);
        assert_eq!(power(2, 0.5), [0xffffff, 0x808080, 0]);
        assert_eq!(power(2, 1.0), [0; 3]);
        assert_eq!(power(4, 1.0), [0xffffff; 3]);
        assert_eq!(power(5, 0.0), [0; 3]);
        assert_ne!(
            power(3, 0.0),
            render_scene(&POINTS, &layer, 2.0, 3, 0.0).unwrap()
        );
    }

    #[test]
    fn animations_are_deterministic_and_vary_with_time() {
        for effect in 1..=24 {
            let layer = basic(effect, 0xc8ff30, 0x1000d0);
            let first = frame(&layer, 0.25);
            assert_eq!(first, frame(&layer, 0.25), "effect {effect}");
            assert_ne!(first, frame(&layer, 0.68), "effect {effect}");
        }
    }

    #[test]
    fn rejects_invalid_buffers_before_rendering() {
        let layer = basic(8, 0xffffff, 0);
        assert!(render_scene(&POINTS, &layer[..12], 0.0, 0, 0.0).is_err());
        assert!(render_scene(&POINTS[..14], &layer, 0.0, 0, 0.0).is_err());
        assert!(render_scene(&POINTS, &layer, f64::NAN, 0, 0.0).is_err());
        assert!(render_scene(&POINTS, &layer, 0.0, 6, 0.0).is_err());
        let mut invalid = layer;
        invalid[10] = 0.5;
        assert!(render_scene(&POINTS, &invalid, 0.0, 0, 0.0).is_err());
        assert!(render_scene(&POINTS, &layer.repeat(17), 0.0, 0, 0.0).is_err());
        assert_eq!(render_scene(&[], &[], 0.0, 0, 0.0).unwrap(), []);
    }
}
