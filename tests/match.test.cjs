// The matching set (node tests/match.test.cjs): what the rebuild draws, side by side with what VR Portal's own code
// draws, picture by picture. Each pair is drawn at the same view and the same moment: VR Portal's on its own three.js
// (r128, WebGL), the rebuild's on three.js r178 (WebGPU, or WebGL where there is none). Needs VR Portal's folder beside
// this one (../VR-Portal), or its place in VRP_DIR (as on GitHub).
//   scenes: Waves (Tide, Heather, Ember), the Sky, the Hangar and the Notebook from four directions each
//   the Water style's water in its vial, after the same 60 steps of time
//   tiles: two tiles in each of VR Portal's eight styles, drawn by its real engine and by the rebuild's drawing thread
// How alike: the mean difference, and the difference that 99 in 100 pixels stay within, out of 255.
'use strict';
const path = require('path'), fs = require('fs');
const { root, serve, browser, ok, done, wait } = require('./lib.cjs');
const t0 = Date.now(), VRP = process.env.VRP_DIR || path.join(root, '..', 'VR-Portal');
if (!fs.existsSync(path.join(VRP, 'v2', 'vr-engine.js'))) { console.log('FAIL VR Portal is not beside this folder (' + VRP + '): nothing to match against'); process.exit(1); }

(async () => {
  const { srv, base } = await serve({ '/wgpu/': root, '/vrp/': VRP, '/cmp/': path.join(__dirname, 'match') }), b = await browser(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 640, height: 480 }, permissions: ['camera'] }), p = await ctx.newPage(), cmp = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message)); await cmp.goto(base + '/cmp/old.html'); await cmp.waitForFunction(() => window.done, null, { timeout: 30000 });
  // two pictures (PNG, as base64) compared in a page of their own: means and the 99th percentile of each pixel's largest difference
  const compare = (a, c) => cmp.evaluate(async ([A, C]) => {
    const load = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; });
    const [ia, ic] = await Promise.all([load(A), load(C)]), w = Math.min(ia.width, ic.width), h = Math.min(ia.height, ic.height);
    const px = (im) => { const cv = new OffscreenCanvas(w, h), g = cv.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, w, h).data; };
    const da = px(ia), dc = px(ic), hist = new Uint32Array(256); let sum = 0, ma = 0, mc = 0;
    for (let i = 0; i < da.length; i += 4) { let mx = 0; for (let k = 0; k < 3; k++) { const d = Math.abs(da[i + k] - dc[i + k]); sum += d; if (d > mx) mx = d; ma += da[i + k]; mc += dc[i + k]; } hist[mx]++; }
    const n = da.length / 4; let acc = 0, p99 = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.99) { p99 = v; break; } }
    return { mean: +(sum / (n * 3)).toFixed(2), p99, old: +(ma / (n * 3)).toFixed(1), new: +(mc / (n * 3)).toFixed(1) };
  }, [a, c]);
  const shot = async (url) => { await p.bringToFront(); await p.goto(base + url); /* (in front: a page behind others is held back by the browser and never gives its picture) */ await p.waitForFunction(() => window.done, null, { timeout: 60000 }); await wait(300); return (await p.screenshot()).toString('base64'); };

  // ---- the scenes ----
  const pair = async (name, kind, q, lim) => { const [o, n] = [await shot('/cmp/old' + kind + '.html?' + q), await shot('/cmp/new' + kind + '.html?' + q)], r = await compare(o, n); ok(name + ' matches VR Portal\'s (mean ' + r.mean + ', 99% within ' + r.p99 + ' of 255)', r.mean <= lim[0] && r.p99 <= lim[1] && Math.abs(r.old - r.new) < 2, r); };
  for (const pal of ['tide', 'heather', 'ember']) await pair('Waves, ' + pal, '', 'p=' + pal, [1, 3]);
  await pair('the Sky', 'sky', '', [2, 40]); /* (its stars are single pixels: a pixel's width of difference in where one falls counts in full) */
  for (const v of [[0, -20], [90, 10], [0, 35], [180, -5]]) await pair('the Hangar, looking ' + v[0] + ' across and ' + v[1] + ' up', 'hangar', 'yaw=' + v[0] + '&pitch=' + v[1], [1, 3]);
  for (const v of [[0, 5], [50, -5], [-48, 2], [180, 12]]) await pair('the Notebook, looking ' + v[0] + ' across and ' + v[1] + ' up', 'notebook', 'yaw=' + v[0] + '&pitch=' + v[1], [1, 4]);
  { const [o, n] = [await shot('/cmp/oldwater.html'), await shot('/cmp/newwater.html')], r = await compare(o, n);
    ok('the Water style\'s water matches VR Portal\'s in its shapes (mean ' + r.mean + '; a little brighter: see-through colours mix in linear light here)', r.mean <= 6 && Math.abs(r.old - r.new) < 6, r); }

  // ---- the tiles, in VR Portal's eight styles ----
  const app = await ctx.newPage(); app.on('pageerror', (e) => errs.push(e.message));
  await app.goto(base + '/wgpu/?auto=1'); await app.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 90000 }); await app.click('#go'); await wait(1500);
  const ref = await ctx.newPage(); await ref.goto(base + '/cmp/oldtile.html'); await ref.waitForFunction(() => window.done, null, { timeout: 60000 });
  for (const st of ['glass', 'paper', 'neon', 'colour', 'plain', 'studio', 'water', 'notebook']) for (const [nm, idx] of [['Paint', 8], ['Fruit Slicer VR', 1]]) {
    const o = (await ref.evaluate(([s, n]) => window.tile(s, n), [st, nm])).split(',')[1];
    await app.evaluate(([s, i]) => { window.__testTile = null; window.__app.test({ tile: i, style: s }); }, [st, idx]); await app.waitForFunction(() => window.__testTile, null, { timeout: 15000 });
    const n = await app.evaluate(() => { let s = ''; const u = new Uint8Array(window.__testTile); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); });
    const r = await compare(o, n); ok('the ' + st + ' style, the ' + nm + ' tile, matches VR Portal\'s (mean ' + r.mean + ', 99% within ' + r.p99 + ')', r.mean <= 1 && r.p99 <= 3, r);
  }
  ok('no error on any page', errs.length === 0, errs.slice(0, 3).join(' | ') || null);
  await b.close(); srv.close();
  process.exit(done('matches', t0) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
