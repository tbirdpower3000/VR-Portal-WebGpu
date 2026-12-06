//! Head prediction: the turn now, carried on at the head's own turning speed to a moment a little ahead.

const N: usize = 32;
type Q = [f64; 4]; // x, y, z, w

fn mul(a: Q, b: Q) -> Q {
    [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
     a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
     a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
     a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
}
fn inv(q: Q) -> Q { [-q[0], -q[1], -q[2], q[3]] }
fn norm(q: Q) -> Q { let l = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).sqrt(); if l < 1e-12 { [0.0, 0.0, 0.0, 1.0] } else { [q[0] / l, q[1] / l, q[2] / l, q[3] / l] } }
/// the turn from a to b as a rotation vector (axis times angle, radians), in the world's frame
fn delta(a: Q, b: Q) -> [f64; 3] {
    let mut d = mul(b, inv(a)); if d[3] < 0.0 { d = [-d[0], -d[1], -d[2], -d[3]]; }
    let s = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt(); if s < 1e-12 { return [0.0; 3]; }
    let ang = 2.0 * s.atan2(d[3]); [d[0] / s * ang, d[1] / s * ang, d[2] / s * ang]
}
/// a rotation vector made a quaternion
fn exp(v: [f64; 3]) -> Q {
    let ang = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt(); if ang < 1e-12 { return [0.0, 0.0, 0.0, 1.0]; }
    let s = (ang / 2.0).sin() / ang; [v[0] * s, v[1] * s, v[2] * s, (ang / 2.0).cos()]
}

pub struct Head { t: [f64; N], q: [Q; N], n: usize, head: usize, rate: [f64; 3], pub max_lead: f64 }

impl Head {
    pub const fn new() -> Self { Head { t: [0.0; N], q: [[0.0, 0.0, 0.0, 1.0]; N], n: 0, head: 0, rate: [0.0; 3], max_lead: 40.0 } }
    fn newest(&self) -> usize { (self.head + N - 1) % N }
    pub fn push(&mut self, t: f64, q: Q) {
        let q = norm(q);
        if self.n > 0 { let k = self.newest(); if t <= self.t[k] { return; } }
        self.t[self.head] = t; self.q[self.head] = q; self.head = (self.head + 1) % N; if self.n < N { self.n += 1; }
        // the turning speed over the last 40 ms or more (the reading furthest back within 120 ms), eased so one odd reading does not jolt it
        let k = self.newest(); let mut j = k; let mut back = 0;
        while back + 1 < self.n { let p = (j + N - 1) % N; if t - self.t[p] > 120.0 { break; } j = p; back += 1; if t - self.t[j] >= 40.0 { break; } }
        let dt = (t - self.t[j]) / 1000.0;
        if j != k && dt > 0.005 { let d = delta(self.q[j], self.q[k]); for a in 0..3 { self.rate[a] += (d[a] / dt - self.rate[a]) * 0.6; } }
    }
    pub fn at(&self, t: f64) -> Option<Q> {
        if self.n == 0 { return None; }
        let k = self.newest(); let ahead = ((t - self.t[k]).max(0.0)).min(self.max_lead) / 1000.0;
        Some(norm(mul(exp([self.rate[0] * ahead, self.rate[1] * ahead, self.rate[2] * ahead]), self.q[k])))
    }
    // straight ahead set afresh (Recenter, back from a game, the phone turned): the readings before it are of another
    // straight ahead, and a turning speed worked out across the jump would carry the view far past where the head is
    pub fn reset(&mut self) { self.n = 0; self.head = 0; self.rate = [0.0; 3]; }
    pub fn rate_deg(&self) -> f64 { (self.rate[0] * self.rate[0] + self.rate[1] * self.rate[1] + self.rate[2] * self.rate[2]).sqrt().to_degrees() }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn yaw(deg: f64) -> Q { let a = deg.to_radians() / 2.0; [0.0, a.sin(), 0.0, a.cos()] }
    fn yaw_of(q: Q) -> f64 { 2.0 * q[1].atan2(q[3]).to_degrees() }
    #[test]
    fn steady_turn_is_carried_ahead() {
        let mut h = Head::new();
        for i in 0..20 { let t = i as f64 * 16.0; h.push(t, yaw(60.0 * t / 1000.0)); } // 60 degrees a second
        let last = 19.0 * 16.0; let q = h.at(last + 30.0).unwrap();
        assert!((yaw_of(q) - 60.0 * (last + 30.0) / 1000.0).abs() < 0.05, "predicted {}", yaw_of(q));
        assert!((h.rate_deg() - 60.0).abs() < 1.0, "rate {}", h.rate_deg());
    }
    #[test]
    fn a_reset_forgets_the_turn_across_a_jump() {
        let mut h = Head::new();
        for i in 0..10 { h.push(i as f64 * 16.0, yaw(0.0)); }
        h.reset(); h.push(160.0, yaw(30.0)); h.push(176.0, yaw(30.0)); // straight ahead moved by 30 degrees: no turn
        assert!((yaw_of(h.at(200.0).unwrap()) - 30.0).abs() < 1e-9, "predicted {}", yaw_of(h.at(200.0).unwrap()));
        let mut g = Head::new();
        for i in 0..10 { g.push(i as f64 * 16.0, yaw(0.0)); }
        g.push(160.0, yaw(30.0)); // without it, the jump reads as a fast turn and the view is carried past
        assert!((yaw_of(g.at(200.0).unwrap()) - 30.0).abs() > 5.0);
    }
    #[test]
    fn still_head_stays_still_and_lead_is_capped() {
        let mut h = Head::new();
        for i in 0..10 { h.push(i as f64 * 16.0, yaw(10.0)); }
        assert!((yaw_of(h.at(500.0).unwrap()) - 10.0).abs() < 1e-9);
        let mut g = Head::new(); g.max_lead = 40.0;
        for i in 0..20 { let t = i as f64 * 16.0; g.push(t, yaw(100.0 * t / 1000.0)); }
        let q = g.at(19.0 * 16.0 + 1000.0).unwrap(); // a second ahead is not guessed: 40 ms at most
        assert!((yaw_of(q) - 100.0 * (19.0 * 16.0 + 40.0) / 1000.0).abs() < 0.1);
    }
}
