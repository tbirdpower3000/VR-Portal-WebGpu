//! Distance fields for sharp letters (step 3).
//!
//! Letters are drawn once, large, into a sheet of pictures by the drawing thread (the browser's own letter drawing).
//! This turns that sheet's coverage (0 to 255 for each pixel) into a distance field: for each pixel, how far it is
//! from the letter's edge, inside or out. The graphics chip then draws any size of letter from it with a sharp edge,
//! by cutting at the middle value, instead of blurring a fixed picture when it is enlarged or shrunk.
//!
//! The distance is the true straight-line one, found with Felzenszwalb and Huttenlocher's exact method (2012, "Distance
//! Transforms of Sampled Functions"): one pass along every row, then one along every column, each in time proportional
//! to its length. The edge between pixels is placed by their coverage, as in Mapbox's TinySDF (BSD licence, the idea
//! only), so the edge is finer than a pixel.

const INF: f64 = 1e20;

pub struct Sdf {
    pub input: Vec<u8>,
    pub output: Vec<u8>,
    outer: Vec<f64>,
    inner: Vec<f64>,
    f: Vec<f64>,
    d: Vec<f64>,
    v: Vec<usize>,
    z: Vec<f64>,
}

impl Sdf {
    pub const fn new() -> Self {
        Sdf { input: Vec::new(), output: Vec::new(), outer: Vec::new(), inner: Vec::new(), f: Vec::new(), d: Vec::new(), v: Vec::new(), z: Vec::new() }
    }

    /// Room for a sheet of w by h pixels; gives the place to write its coverage.
    pub fn alloc(&mut self, w: usize, h: usize) -> *mut u8 {
        let n = w * h;
        self.input.clear();
        self.input.resize(n, 0);
        self.output.clear();
        self.output.resize(n, 0);
        self.outer.resize(n, 0.0);
        self.inner.resize(n, 0.0);
        let m = w.max(h);
        self.f.resize(m, 0.0);
        self.d.resize(m, 0.0);
        self.v.resize(m, 0);
        self.z.resize(m + 1, 0.0);
        self.input.as_mut_ptr()
    }

    /// The distance field of the sheet in `input`, into `output`: 128 on the edge, higher inside, lower outside, and
    /// 0 or 255 at `spread` pixels or more from it.
    pub fn make(&mut self, w: usize, h: usize, spread: f64) {
        let n = w * h;
        if self.input.len() < n || w == 0 || h == 0 { return; }
        for i in 0..n {
            let a = self.input[i] as f64 / 255.0;
            if a >= 1.0 { self.outer[i] = 0.0; self.inner[i] = INF; }
            else if a <= 0.0 { self.outer[i] = INF; self.inner[i] = 0.0; }
            else { let o = (0.5 - a).max(0.0); let p = (a - 0.5).max(0.0); self.outer[i] = o * o; self.inner[i] = p * p; }
        }
        self.edt2d(true, w, h);
        self.edt2d(false, w, h);
        let s = spread.max(1.0);
        for i in 0..n {
            let dist = self.outer[i].sqrt() - self.inner[i].sqrt(); // (outside: positive)
            let v = 0.5 - dist / (2.0 * s);
            self.output[i] = (v.max(0.0).min(1.0) * 255.0).round() as u8;
        }
    }

    fn edt2d(&mut self, outer: bool, w: usize, h: usize) {
        for x in 0..w { self.pass(outer, x, w, h); }
        for y in 0..h { self.pass(outer, y * w, 1, w); }
    }

    // one row or column: `len` values from `start`, `stride` apart, replaced by their squared distance transform
    fn pass(&mut self, outer: bool, start: usize, stride: usize, len: usize) {
        let grid = if outer { &mut self.outer } else { &mut self.inner };
        let (f, d, v, z) = (&mut self.f, &mut self.d, &mut self.v, &mut self.z);
        for q in 0..len { f[q] = grid[start + q * stride]; }
        // the lower envelope of the parabolas rooted at each value (as in the paper and in TinySDF)
        let mut k: isize = 0;
        v[0] = 0; z[0] = -INF; z[1] = INF;
        for q in 1..len {
            let mut s;
            loop {
                let r = v[k as usize];
                s = (f[q] - f[r] + (q * q) as f64 - (r * r) as f64) / (q as f64 - r as f64) / 2.0;
                if s <= z[k as usize] { k -= 1; if k < 0 { break; } } else { break; }
            }
            k += 1; let ku = k as usize;
            v[ku] = q; z[ku] = s; z[ku + 1] = INF;
        }
        let mut k = 0usize;
        for q in 0..len {
            while z[k + 1] < q as f64 { k += 1; }
            let r = v[k]; let dq = q as f64 - r as f64;
            d[q] = dq * dq + f[r];
        }
        for q in 0..len { grid[start + q * stride] = d[q]; }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // a filled disc of radius 10 in a 40 by 40 sheet: the field should read the true distance to the circle
    #[test]
    fn a_disc_reads_its_true_distance() {
        let (w, h, r, spread) = (40usize, 40usize, 10.0f64, 8.0f64);
        let mut s = Sdf::new();
        s.alloc(w, h);
        for y in 0..h { for x in 0..w {
            let dx = x as f64 + 0.5 - 20.0; let dy = y as f64 + 0.5 - 20.0;
            let e = r - (dx * dx + dy * dy).sqrt(); // (inside: positive)
            s.input[y * w + x] = ((e + 0.5).max(0.0).min(1.0) * 255.0).round() as u8;
        } }
        s.make(w, h, spread);
        let mut worst = 0.0f64;
        for y in 0..h { for x in 0..w {
            let dx = x as f64 + 0.5 - 20.0; let dy = y as f64 + 0.5 - 20.0;
            let truth = (dx * dx + dy * dy).sqrt() - r; // (outside: positive)
            if truth.abs() > spread - 1.0 { continue; }
            let got = (0.5 - s.output[y * w + x] as f64 / 255.0) * 2.0 * spread;
            worst = worst.max((got - truth).abs());
        } }
        assert!(worst < 0.75, "worst error {} pixels", worst);
    }

    #[test]
    fn an_empty_sheet_is_all_outside_and_a_full_one_all_inside() {
        let mut s = Sdf::new();
        s.alloc(8, 8);
        s.make(8, 8, 4.0);
        assert!(s.output.iter().all(|&v| v == 0));
        for p in s.input.iter_mut() { *p = 255; }
        s.make(8, 8, 4.0);
        assert!(s.output.iter().all(|&v| v == 255));
    }
}
