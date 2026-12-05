//! The hand: its 21 points smoothed (a One-Euro filter: steady when the hand is still, quick when it moves), and the
//! pinch read from them (thumb tip to index tip, as a share of the hand's own size, with a gap between closing and
//! opening so a pinch on the edge does not flicker). The same numbers as VR Portal: closes below 0.30, opens above 0.48.

pub const POINTS: usize = 21;
const MIN_CUT: f64 = 1.5; // (Hz: how much a still hand is steadied)
const BETA: f64 = 0.8;    // (how quickly the steadying gives way as the hand moves, per unit of picture a second)
const D_CUT: f64 = 1.0;

fn alpha(cut: f64, dt: f64) -> f64 { let tau = 1.0 / (2.0 * core::f64::consts::PI * cut); 1.0 / (1.0 + tau / dt) }

pub struct Hand { pub raw: [f64; POINTS * 3], pub out: [f64; POINTS * 3], d: [f64; POINTS * 3], t: f64, seen: bool, pub pinch: bool, pub ratio: f64, pub close: f64, pub open: f64 }

impl Hand {
    pub const fn new() -> Self { Hand { raw: [0.0; POINTS * 3], out: [0.0; POINTS * 3], d: [0.0; POINTS * 3], t: 0.0, seen: false, pinch: false, ratio: 1.0, close: 0.30, open: 0.48 } }
    /// a new look at the hand (raw filled in), at time t in ms; gives whether it is pinching
    pub fn update(&mut self, t: f64) -> bool {
        if !self.seen || t <= self.t || t - self.t > 300.0 { self.out = self.raw; self.d = [0.0; POINTS * 3]; self.seen = true; }
        else {
            let dt = (t - self.t) / 1000.0;
            for i in 0..POINTS * 3 {
                let dx = (self.raw[i] - self.out[i]) / dt;
                let ad = alpha(D_CUT, dt); self.d[i] += ad * (dx - self.d[i]);
                let cut = MIN_CUT + BETA * self.d[i].abs(); let a = alpha(cut, dt);
                self.out[i] += a * (self.raw[i] - self.out[i]);
            }
        }
        self.t = t;
        // the pinch, from the steadied points: thumb tip (4) to index tip (8), over wrist (0) to the middle finger's knuckle (9)
        let p = |k: usize| [self.out[k * 3], self.out[k * 3 + 1], self.out[k * 3 + 2]];
        let dist = |a: [f64; 3], b: [f64; 3]| ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt();
        let size = dist(p(0), p(9)).max(1e-6); self.ratio = dist(p(4), p(8)) / size;
        if self.pinch { if self.ratio > self.open { self.pinch = false; } } else if self.ratio < self.close { self.pinch = true; }
        self.pinch
    }
    pub fn lost(&mut self) { self.seen = false; self.pinch = false; }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn hand(gap: f64, jitter: f64, k: u32) -> [f64; POINTS * 3] {
        let mut r = [0.0; POINTS * 3];
        for i in 0..POINTS { r[i * 3] = 0.5 + 0.01 * i as f64; r[i * 3 + 1] = 0.5; }
        r[0 * 3 + 1] = 0.7; r[9 * 3 + 1] = 0.5; r[0 * 3] = 0.5; r[9 * 3] = 0.5; // (wrist to knuckle: 0.2 of the picture)
        r[4 * 3] = 0.45; r[4 * 3 + 1] = 0.45; r[8 * 3] = 0.45 + gap * 0.2; r[8 * 3 + 1] = 0.45;
        let n = ((k.wrapping_mul(2654435761) >> 16) % 1000) as f64 / 1000.0 - 0.5; for v in r.iter_mut() { *v += n * jitter; }
        r
    }
    #[test]
    fn pinch_closes_and_opens_with_a_gap() {
        let mut h = Hand::new(); let mut t = 0.0; let mut states = vec![];
        for gap in [0.8, 0.6, 0.4, 0.25, 0.2, 0.35, 0.45, 0.6] { h.raw = hand(gap, 0.0, 0); for _ in 0..30 { t += 33.0; h.update(t); } states.push(h.pinch); }
        assert_eq!(states, vec![false, false, false, true, true, true, true, false], "ratio {}", h.ratio);
    }
    #[test]
    fn a_still_hand_is_steadied() {
        // the typical wobble (root mean square), steadied against as it came
        let mut h = Hand::new(); let mut t = 0.0; let (mut raw_sq, mut out_sq, mut n) = (0.0f64, 0.0f64, 0.0f64);
        for k in 0..400u32 { h.raw = hand(0.8, 0.01, k); t += 33.0; h.update(t); if k > 20 { raw_sq += (h.raw[3] - 0.51).powi(2); out_sq += (h.out[3] - 0.51).powi(2); n += 1.0; } }
        let (raw_rms, out_rms) = ((raw_sq / n).sqrt(), (out_sq / n).sqrt());
        assert!(out_rms < raw_rms * 0.6, "steadied {} against {}", out_rms, raw_rms);
    }
}
