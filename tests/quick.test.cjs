// The quick set: the most important checks, run before every push (node tests/quick.test.cjs) and on GitHub after it.
// About two minutes. Three sessions, as the app is used:
//   1. landscape, the page turning the head by itself (?auto=1) and a made-up hand (?fakehand=1): ready before Start,
//      drawing, tiles by VR Portal's code, a window opened by a pinch and closed by Close, every scene, a change of
//      style, the 3D viewer, the Webcam's window; then the hand taken away: resting the ring picks, then a tap (the
//      viewer's button) picks; the report's lines; a second Start after Stop.
//   2. the phone on its side with the screen upright (rotation lock): the view turned a quarter.
//   3. a made-up sky (?skytest=1): the Bird tracker follows a small thing crossing it, its ring within a degree.
// On this PC it uses the installed Chrome (the graphics card, WebGPU); on GitHub, Playwright's own browser, which
// draws with WebGL in software: the limits below allow for that.
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const { root, serve, browser, ok, done, wait } = require('./lib.cjs');
const t0 = Date.now(), CI = !!process.env.CI, PIC_MIN = CI ? 5 : 30; /* (pictures a second at least: software drawing on GitHub is slow) */

// ---- the files ----
const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]));
const js = walk('src').filter((f) => f.endsWith('.js'));
const unparsed = js.filter((f) => spawnSync(process.execPath, ['--check', path.join(root, f)]).status !== 0);
ok('every file in src/ reads as whole statements (' + js.length + ' files)', unparsed.length === 0, unparsed.join(', ') || null);
const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8'), m = /const PARTS = \[([^\]]*)\]/.exec(main);
const listed = m ? m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')) : [], all = walk('src').concat(walk('wasm')).filter((f) => /\.(js|wasm)$/.test(f));
ok('every file is in the refresh list (PARTS), so a phone cannot keep an old one', all.every((f) => listed.includes(f)), all.filter((f) => !listed.includes(f)).join(', ') || null);
const wasm = fs.statSync(path.join(root, 'wasm/portal_core.wasm')).size;
ok('the Rust part is built (wasm/portal_core.wasm)', wasm > 30000, wasm + ' bytes');
const VERSION = (/const VERSION = '([0-9.]+)'/.exec(main) || [])[1], readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
ok('the version is in the README\'s list', !!VERSION && readme.includes('- ' + VERSION + ':'), VERSION);

(async () => {
  const { srv, base } = await serve(), b = await browser(), errs = [];
  const watch = (p) => { p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (c) => { if (c.type() === 'error') errs.push(c.text().slice(0, 200)); }); };
  const S = (p) => p.evaluate(() => window.__app.stats);

  // ---- 1. landscape, the made-up hand ----
  { const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, permissions: ['camera'] }), p = await ctx.newPage(); watch(p);
    await p.goto(base + '/?auto=1&fakehand=1'); await p.evaluate(() => { localStorage.setItem('vrStreamCode', JSON.stringify('246813')); localStorage.setItem('vrStyle', JSON.stringify('glass')); }); await p.reload();
    const t1 = Date.now(); await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 90000 });
    ok('the start page says Ready, everything made before Start', (await p.textContent('#handNote')) === 'Ready.', Math.round((Date.now() - t1) / 1000) + ' s');
    ok('the start page shows this version', (await p.textContent('#ver')) === 'Version ' + VERSION, await p.textContent('#ver'));
    await p.click('#go'); await p.evaluate(() => window.__app.look(0, 0)); await wait(4500);
    let s = await S(p);
    ok('drawing: pictures come, none of them late beyond the first seconds', s.seconds >= 2 && s.pictures / s.seconds >= PIC_MIN, Math.round(s.pictures / Math.max(1, s.seconds)) + ' a second, ' + s.backend);
    ok('the tiles are drawn by VR Portal\'s own code', s.tiles && !s.tiles.error && s.tiles.drawn >= 21, s.tiles);
    ok('a pinch on a tile opens its window', s.windows && s.windows.open === 'Objects', s.windows && s.windows.open);
    let closed = false; for (let pitch = -2; pitch >= -26 && !closed; pitch -= 2) { await p.evaluate((pp) => window.__app.look(0, pp), pitch); await wait(1100); s = await S(p); closed = s.windows && s.windows.closed >= 1;
      if (!closed && s.windows && s.windows.hover === 'close') { await p.waitForFunction(() => window.__app.stats.windows.closed >= 1, null, { timeout: 4500 }).catch(() => {}); s = await S(p); closed = s.windows.closed >= 1; } } /* (once Close is lit, held there until the made-up hand's next pinch: it pinches every other second) */
    ok('looking at Close and pinching closes it', closed, s.windows);
    // the made-up hand goes: what follows is done by the checks' own hooks, the ring held high, on nothing
    await p.evaluate(() => { window.__app.handOff(); window.__app.look(0, 40); }); await wait(500);
    await p.evaluate(() => window.__app.test({ open: 'Surroundings' })); await wait(500);
    const seen = []; for (const id of ['scene', 'next', 'next', 'next', 'next', 'next']) { await p.evaluate((i) => window.__app.test({ choose: i }), id); await wait(1200); s = await S(p); seen.push(s.surround && s.surround.scene); }
    ok('every scene can be chosen: the Sky, Waves in three palettes, the Hangar, the Notebook', JSON.stringify(seen) === JSON.stringify(['Sky', 'Waves, Tide', 'Waves, Heather', 'Waves, Ember', 'Hangar', 'Notebook']), seen);
    ok('the scene chosen is kept in VR Portal\'s own setting', (await p.evaluate(() => localStorage.getItem('vrHomeBackdrop'))) === '"notebook"');
    await p.evaluate(() => window.__app.test({ choose: 'next' })); await wait(300);
    await p.evaluate(() => window.__app.test({ open: 'Settings' })); await wait(500); await p.evaluate(() => window.__app.test({ choose: 'style:neon' })); await wait(2500);
    s = await S(p); ok('a change of style redraws the tiles in it', s.tiles && s.tiles.style === 'Neon', s.tiles && s.tiles.style);
    await p.evaluate(() => window.__app.test({ choose: 'style:glass' })); await wait(1500);
    await p.evaluate(() => window.__app.test({ open: '3D viewer' })); await wait(6000);
    s = await S(p); ok('the 3D viewer opens VR Portal\'s headset', s.viewer && s.viewer.on && s.viewer.model === 'Modular headset', s.viewer);
    await p.evaluate(() => window.__app.test({ open: 'Webcam' })); await wait(1200);
    s = await S(p); ok('the Webcam\'s window opens (and the model goes with the viewer\'s window)', s.windows && s.windows.open === 'Webcam', s.windows && s.windows.open);
    // resting the ring, with no hand seen for three seconds, picks; then a tap
    await p.evaluate(() => { window.__app.test({ close: true }); window.__app.look(-16.2, 0); }); await wait(5000);
    s = await S(p); ok('resting the ring on a tile it was turned to picks it, once (no hand in view; the window that opens is not picked from)', s.picking && s.picking.by.rest === 1 && s.windows.open === '3D viewer', [s.picking && s.picking.by, s.windows.open]);
    await p.evaluate(() => { window.__app.test({ close: true }); window.__app.look(16.2, 0); }); await wait(250); await p.mouse.click(426, 200); await wait(1500);
    s = await S(p); ok('a tap (the viewer\'s button) picks what the ring is on', s.picking && s.picking.by.tap >= 1 && s.windows.open === 'Room measure', [s.picking && s.picking.by, s.windows.open]);
    // held still on a tile, with no hand: nothing is picked by the head's own stillness (VR Portal's rule: brought, not swayed onto)
    await p.evaluate(() => { window.__app.test({ close: true }); }); await wait(3500); s = await S(p);
    ok('a ring held still on a tile, with no turn of the head to it, picks nothing', s.picking.by.rest === 1 && !s.windows.open, [s.picking.by, s.windows.open]);
    await p.evaluate(() => window.__app.stop());
    const rep = await p.evaluate(() => document.getElementById('txt').value);
    const want = ['Drawn with:', 'Lens:', 'Windows:', 'Tiles:', 'Surroundings:', '3D viewer:', 'Webcam:', 'Sky tracker:', 'Picking:', 'Pictures (drawing thread):', 'Camera:', 'Hand:', 'Head:'];
    ok('the report has each of its lines', want.every((w) => rep.split('\n').some((l) => l.startsWith(w))), want.filter((w) => !rep.includes(w)).join(', ') || null);
    ok('the report says nothing could not be made', !/could not be (made|loaded)/.test(rep));
    await p.waitForFunction(() => window.__app.ready(), null, { timeout: 90000 }); await p.click('#go'); await wait(3500);
    s = await S(p); ok('a second Start after Stop draws again, with a report of its own', s.seconds >= 2 && s.pictures > 0 && s.picking.by.tap === 0, { seconds: s.seconds, tap: s.picking && s.picking.by.tap });
    // (0.11.2) Start pressed at once after Stop, before the next drawing thread is made: GitHub's checks found two made, the second replacing the first
    await p.evaluate(() => { window.__app.stop(); window.__app.stats.seconds = -1000; window.__app.stats.pictures = 0; window.__app.start(true); }); const t2 = Date.now(); /* (the last run's figures made impossible first: only the new run's report can pass) */
    await p.waitForFunction(() => window.__app.stats.seconds >= 2 && window.__app.stats.pictures > 0, null, { timeout: 15000 }).catch(() => {}); /* (everything is made afresh after Stop: several seconds on GitHub's software drawing) */
    s = await S(p); ok('Start pressed at once after Stop draws too', s.seconds >= 2 && s.pictures > 0, { seconds: s.seconds, pictures: s.pictures, after: Math.round((Date.now() - t2) / 1000) + ' s' });
    await p.evaluate(() => window.__app.stop()); await ctx.close(); }

  // ---- 2. the phone on its side, the screen upright (rotation lock) ----
  { const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, permissions: ['camera'] }), p = await ctx.newPage(); watch(p);
    await p.addInitScript(() => { if (window.DeviceOrientationEvent) DeviceOrientationEvent.requestPermission = async () => 'granted'; });
    await p.goto(base + '/?fakehand=1'); await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 90000 }); await p.click('#go'); await wait(1500);
    await p.evaluate(() => { window.__t = setInterval(() => { const ev = new Event('deviceorientation'); Object.assign(ev, { alpha: 0, beta: 0, gamma: -90 }); dispatchEvent(ev); }, 16); }); await wait(1500);
    const tr = await p.evaluate(() => document.getElementById('view').style.transform + ' ' + document.getElementById('view').style.width);
    ok('on its side with the screen upright, the view is turned a quarter, the eyes one above the other', /rotate\(90deg\)/.test(tr) && /852px/.test(tr), tr);
    await p.evaluate(() => { clearInterval(window.__t); window.__app.stop(); }); await ctx.close(); }

  // ---- 3. a made-up sky: the Bird tracker ----
  { const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, permissions: ['camera'] }), p = await ctx.newPage(); watch(p);
    await p.goto(base + '/?auto=1&skytest=1'); await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 90000 });
    await p.click('#go'); await p.evaluate(() => window.__app.look(0, 0)); await wait(1200);
    await p.evaluate(() => window.__app.test({ open: 'Bird tracker' })); await wait(500); await p.evaluate(() => window.__app.test({ choose: 'sky:on' }));
    const off = []; for (let i = 0; i < 10; i++) { await wait(500); const r = await p.evaluate(() => { const f = window.__app.stats.skyMarks && window.__app.stats.skyMarks.first; return f ? { d: f.dir, sure: f.sure, truth: window.__app.skyTruth(f.t) } : null; });
      if (r && r.truth && r.sure >= 1) { const yaw = (Math.atan2(-r.d[0], -r.d[2]) * 180) / Math.PI; if (Math.abs(r.truth.yawDeg) < 25) off.push(+Math.abs(yaw - r.truth.yawDeg).toFixed(2)); } }
    const med = off.slice().sort((x, y) => x - y)[off.length >> 1]; /* (the median: the made-up thing jumps back to its start every 4 s, and for a moment after a jump the tracker still follows where it was) */
    ok('the Bird tracker follows a small thing crossing a made-up sky, its ring within a degree of it (most looks)', off.length >= 3 && med < 1, { median: med, all: off });
    await p.evaluate(() => window.__app.stop()); await ctx.close(); }

  ok('no error on any page', errs.length === 0, errs.slice(0, 3).join(' | ') || null);
  await b.close(); srv.close();
  process.exit(done('quick checks', t0) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
