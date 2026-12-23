mod scene;
pub use scene::{render_scene, render_timed};

/// RGB24 frame. Offset is local to a single strip.
pub fn render(colors: &[u32], brightness: u32, offset: usize) -> Result<Vec<u32>, String> {
    if colors.is_empty() || colors.len() > 4096 || brightness > 100 ||
        colors.iter().any(|v| *v > 0xFFFFFF) {
        return Err("invalid strip".into());
    }
    let len = colors.len();
    let dim = |v: u32| ((v & 255) * brightness + 50) / 100;
    Ok((0..len).map(|i| {
        let c = colors[(i + len - offset % len) % len];
        dim(c >> 16) << 16 | dim(c >> 8) << 8 | dim(c)
    }).collect())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn wraps_and_dims() {
        assert_eq!(render(&[0xff0000,0x00ff00], 50, 3).unwrap(), [0x008000,0x800000]);
    }
    #[test]
    fn rejects_invalid_inputs() {
        assert!(render(&[],50,0).is_err());
        assert!(render(&[0],101,0).is_err());
        assert!(render(&[0x1000000],80,0).is_err());
    }
}
