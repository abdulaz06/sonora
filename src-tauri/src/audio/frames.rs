//! Sample-frame helpers for the capture callbacks: pure functions with no
//! platform code, so they're unit-tested on every platform. The macOS tap uses
//! all of them; the WASAPI callback keeps its own (unchanged) downmix.
#![cfg_attr(not(target_os = "macos"), allow(dead_code))]

/// Interleave planar buffers (one slice per channel) into `out`, which is
/// cleared first. The shortest plane sets the frame count; returns it.
/// Reuses `out`'s capacity: no allocation once it is large enough.
pub fn interleave(planes: &[&[f32]], out: &mut Vec<f32>) -> usize {
    out.clear();
    let frames = planes.iter().map(|p| p.len()).min().unwrap_or(0);
    for i in 0..frames {
        for p in planes {
            out.push(p[i]);
        }
    }
    frames
}

/// Average each interleaved frame to mono, passing each value to `sink`
/// (the same downmix the WASAPI callback applies).
#[inline]
pub fn downmix(data: &[f32], channels: usize, mut sink: impl FnMut(f32)) {
    let ch = channels.max(1);
    for frame in data.chunks_exact(ch) {
        sink(frame.iter().sum::<f32>() / ch as f32);
    }
}

/// Whether any sample is non-zero (digital silence is exactly 0.0).
#[inline]
pub fn has_sound(data: &[f32]) -> bool {
    data.iter().any(|&x| x != 0.0)
}

/// A Core Audio four-character status as text (`'!obj'`), or the number.
pub fn os_status(status: i32) -> String {
    let b = status.to_be_bytes();
    if b.iter().all(|c| c.is_ascii_graphic() || *c == b' ') {
        format!("'{}' ({status})", String::from_utf8_lossy(&b))
    } else {
        status.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interleaves_planes() {
        let l = [1.0, 2.0, 3.0];
        let r = [-1.0, -2.0, -3.0];
        let mut out = Vec::new();
        assert_eq!(interleave(&[&l, &r], &mut out), 3);
        assert_eq!(out, vec![1.0, -1.0, 2.0, -2.0, 3.0, -3.0]);
    }

    #[test]
    fn interleave_uses_the_shortest_plane_and_reuses_capacity() {
        let mut out = Vec::with_capacity(64);
        let cap = out.capacity();
        assert_eq!(interleave(&[&[1.0, 2.0, 3.0], &[4.0, 5.0]], &mut out), 2);
        assert_eq!(out, vec![1.0, 4.0, 2.0, 5.0]);
        assert_eq!(out.capacity(), cap);
        assert_eq!(interleave(&[], &mut out), 0);
        assert!(out.is_empty());
    }

    #[test]
    fn downmixes_to_mono() {
        let mut got = Vec::new();
        downmix(&[1.0, 0.0, 0.5, 0.5, -1.0, 1.0], 2, |x| got.push(x));
        assert_eq!(got, vec![0.5, 0.5, 0.0]);
        got.clear();
        downmix(&[0.25, -0.25], 1, |x| got.push(x));
        assert_eq!(got, vec![0.25, -0.25]);
        got.clear();
        // A trailing partial frame is ignored; zero channels behaves as mono.
        downmix(&[1.0, 1.0, 1.0], 2, |x| got.push(x));
        assert_eq!(got, vec![1.0]);
        got.clear();
        downmix(&[0.5], 0, |x| got.push(x));
        assert_eq!(got, vec![0.5]);
    }

    #[test]
    fn silence_is_exact_zero() {
        assert!(!has_sound(&[0.0, 0.0, -0.0]));
        assert!(has_sound(&[0.0, 1e-9]));
        assert!(!has_sound(&[]));
    }

    #[test]
    fn formats_core_audio_status() {
        assert_eq!(os_status(0x216f626a), "'!obj' (560947818)");
        assert_eq!(os_status(-50), "-50");
        assert_eq!(os_status(0), "0");
    }
}
