// The quick set: the most important checks, run before every push (node tests/quick.test.cjs) and on GitHub after it.
// About three minutes. Its sessions, as the app is used:
//   1. landscape, the page turning the head by itself (?auto=1) and a made-up hand (?fakehand=1): ready before Start,
//      drawing, tiles by VR Portal's code, a window opened by a pinch and closed by Close, every scene, a change of
//      style, the 3D viewer, the Webcam's window; then the hand taken away: resting the ring picks, then a tap (the
//      viewer's button) picks; the report's lines; a second Start after Stop.
//   2. the phone on its side with the screen upright (rotation lock): the view turned a quarter.
//   3. a made-up sky (?skytest=1): the Bird tracker follows a small thing crossing it, its ring within a degree.
//   4. Blocks: blocks put down where the ring is (each one seen in the picture), taken away, undone, the table
//      cleared on a second pick, kept under VR Portal's own name, put away with its window. And Paint: its sheet opens,
//      a held pinch with the head turning draws a stroke, its Undo, Clear and Close tools work.
//   5. a made-up Meta Quest (quest.test.cjs): Enter VR, pointing, the Quest's buttons, bare hands, leaving and coming back.
// On this PC it uses the installed Chrome (the graphics card, WebGPU); on GitHub, Playwright's own browser, which
// draws with WebGL in software: the limits below allow for that.
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const { root, serve, browser, ok, done, wait } = require('./lib.cjs');
// a stand-in for YouTube's player (its page cannot be fetched here): a striped picture with the calls Video makes
const FAKE_YT = `window.YT = { Player: function (el, o) { const self = this, d = document.createElement('div'); d.style.cssText = 'width:' + o.width + 'px;height:' + o.height + 'px;background:repeating-linear-gradient(90deg,#d33 0 80px,#fc3 80px 160px);display:flex;align-items:center;justify-content:center;font:700 60px sans-serif;color:#fff'; d.textContent = 'VIDEO'; el.replaceWith(d);
  let t = 0, playing = false, muted = true, vid = o.videoId || ''; window.__yt = window.__yt || []; window.__yt.push(self); window.__ytLoads = window.__ytLoads || [];
  Object.assign(self, { playVideo() { playing = true; o.events.onStateChange && o.events.onStateChange({ data: 1 }); }, pauseVideo() { playing = false; o.events.onStateChange && o.events.onStateChange({ data: 2 }); }, mute() { muted = true; }, unMute() { muted = false; }, isMuted() { return muted; }, setVolume() {}, seekTo(s) { t = s; }, getCurrentTime() { return t; }, getDuration() { return 596; }, getVideoData() { return { title: 'A stand-in video', video_id: vid }; }, nextVideo() {}, previousVideo() {}, loadVideoById(id) { vid = id; t = 0; window.__ytLoads.push(id); }, getPlayerState() { return playing ? 1 : 2; }, getPlaybackRate() { return 1; }, setPlaybackRate() {}, getPlaylist() { return null; }, end() { o.events.onStateChange && o.events.onStateChange({ data: 0 }); }, destroy() { d.remove(); }, getIframe() { return d; } });
  setInterval(() => { if (playing) t += 0.25; }, 250); setTimeout(() => o.events.onReady && o.events.onReady({ target: self }), 300); } }; setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 50);`;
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
    const want = ['Drawn with:', 'Lens:', 'Windows:', 'Tiles:', 'Surroundings:', '3D viewer:', 'Webcam:', 'Sky tracker:', 'Picking:', 'Pictures (drawing thread):', 'Camera:', 'Hand:', 'Head:', 'Settings:'];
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
    const off = []; for (let i = 0; i < 30 && !(i >= 10 && off.filter((v, k) => k >= off.findIndex((x) => x < 2) && off.findIndex((x) => x < 2) >= 0).length >= 4); i++) { await wait(500); /* (ten readings at least; on until four fresh ones, or 15 s: GitHub's slow machine gives fewer) */ const r = await p.evaluate(() => { const f = window.__app.stats.skyMarks && window.__app.stats.skyMarks.first; return f ? { d: f.dir, sure: f.sure, truth: window.__app.skyTruth(f.t) } : null; });
      if (r && r.truth && r.sure >= 1) { const yaw = (Math.atan2(-r.d[0], -r.d[2]) * 180) / Math.PI; if (Math.abs(r.truth.yawDeg) < 25) off.push(+Math.abs(yaw - r.truth.yawDeg).toFixed(2)); } }
    const from = off.findIndex((v) => v < 2), fresh = from < 0 ? off : off.slice(from); /* (from its first fresh sighting: on GitHub's slow machine its first readings can be stale for a few seconds, 11.98 five times on 6 Dec 2026) */
    const med = fresh.slice().sort((x, y) => x - y)[fresh.length >> 1]; /* (the median: the made-up thing jumps back to its start every 4 s, and for a moment after a jump the tracker still follows where it was) */
    ok('the Bird tracker follows a small thing crossing a made-up sky, its ring within a degree of it (most looks)', fresh.length >= 3 && med < 1, { median: med, all: off });
    await p.evaluate(() => window.__app.stop()); await ctx.close(); }

  // ---- 4. Blocks ----
  { const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, permissions: ['camera'] }), p = await ctx.newPage(); watch(p);
    await p.route('**/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_YT }));
    await ctx.route('**/i.ytimg.com/**', (r) => r.fulfill({ contentType: 'image/jpeg', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAAAkCAIAAAC2bqvFAAAAU0lEQVR4nO3PUQkAIBTAwBfC2IY1giH8OITBAtzm7PV1wwUNaEEDWtCAFjSgBQ1oQQNa0IAWNKAFDWhBA1rQgBY0oAUNaEEDWtCAFjSgBQ1owWMXJrwQ00IHE9YAAAAASUVORK5CYII=', 'base64') })); /* (YouTube's small pictures: a plain orange one here) */ /* (a stand-in for YouTube, as VR Portal's own checks have) */
    await p.addInitScript(() => { localStorage.setItem('vrHomeTaste', JSON.stringify({ ch: { c1: { name: 'A stand-in channel', follow: true } }, words: {}, seen: [], pool: [{ id: 'aaaaaaaaaaa', ch: 'c1', chName: 'A stand-in channel', title: 'The first stand-in video', at: '2026-12-01T00:00:00Z' }, { id: 'bbbbbbbbbbb', ch: 'c1', chName: 'A stand-in channel', title: 'The second stand-in video', at: '2026-12-02T00:00:00Z' }], fetched: {} })); localStorage.removeItem('vrHomeVideo'); /* (Video: a profile with two videos lined up, as VR Portal keeps it) */ localStorage.removeItem('vrBlocks'); localStorage.setItem('vrHomeRest', 'false'); }); /* (no resting: the ring passes over tiles here) */
    await p.goto(base + '/?auto=1&fakehand=1'); await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 90000 });
    await p.click('#go'); await p.evaluate(() => { window.__app.handOff(); window.__app.look(0, 0); }); await wait(4000);
    const w0 = (await S(p)).worst; await p.evaluate(() => window.__app.test({ open: 'Blocks' })); await wait(2200); const w1 = (await S(p)).worst;
    ok('Blocks: opening it does not hold the view (the table is made before Start and kept; made at each opening it held it 200 ms and more)', CI || w1 < Math.max(w0, 30) + 25, CI ? 'not judged on GitHub: software drawing' : { before: Math.round(w0), after: Math.round(w1) });
    const B = async () => { await wait(1100); return (await S(p)).blocks; }; /* (the drawing thread's numbers come once a second) */
    const tap = async (y, pi) => { await p.evaluate(([y, pi]) => window.__app.look(y, pi), [y, pi]); await wait(600); await p.mouse.click(426, 196); await wait(600); };
    // the orange of the blocks, counted in the lower part of the picture (the table), from a screenshot read in the page
    const orange = async () => { await p.evaluate(() => window.__app.look(0, -20)); await wait(1200); const png = (await p.screenshot()).toString('base64');
      return p.evaluate(async (s) => { const i = new Image(); await new Promise((r) => { i.onload = r; i.src = 'data:image/png;base64,' + s; }); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, Math.round(i.height * 0.42), i.width, Math.round(i.height * 0.4)).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 120 && d[k + 1] > 40 && d[k + 1] < 120 && d[k + 2] < 60 && d[k] - d[k + 1] > 60) n++; return n; }, png); };
    const none = await orange(); await tap(0, -20); const one = await orange();
    await tap(4, -22); await tap(-4, -22); await tap(0, -20); const four = await orange(), b4 = await B();
    ok('Blocks: each pinch puts a block where the ring is, and every block is drawn (more of the table orange with four than with one)', b4.count === 4 && one > none && four > one * 1.3, { blocks: b4.count, orange: [none, one, four] }); /* (four against one: before the table is first drawn, its faint preview may or may not be there, so 'none' is not a steady base on GitHub) */
    const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('vrBlocks') || '[]').length);
    ok("Blocks: what is built is kept under VR Portal's own name (vrBlocks)", kept === 4, kept);
    await p.evaluate(() => window.__app.test({ choose: 'blk:mode' })); await tap(0, -20); const rm = await B();
    await p.evaluate(() => window.__app.test({ choose: 'blk:undo' })); await wait(400); const un = await B();
    await p.evaluate(() => window.__app.test({ choose: 'blk:clear' })); await wait(400); const once = await B();
    await p.evaluate(() => window.__app.test({ choose: 'blk:clear' })); await wait(400); const twice = await B();
    ok('Blocks: Remove takes away the block looked at, Undo puts it back, and Clear needs a second pick', rm.mode === 'remove' && rm.count === 3 && un.count === 4 && once.count === 4 && twice.count === 0, { removed: rm.count, undone: un.count, clearOnce: once.count, clearTwice: twice.count });
    await p.evaluate(() => window.__app.test({ choose: 'blk:undo' })); await wait(300);
    await p.evaluate(() => window.__app.test({ close: true })); await wait(1200); const shut = await B();
    // Recenter: looking 60 degrees aside, where you face becomes straight ahead: the middle tile is in front again, a note
    // says so and goes by itself, and the head's turning speed is not thrown by the jump
    await p.evaluate(() => window.__app.test({ rest: false })); /* (Rest to pick off for this check: a test's instant turn reads as a real one, and resting would open a tile) */
    await p.evaluate(() => window.__app.look(0, 0)); await wait(1500); const mid = (await S(p)).aimed;
    await p.evaluate(() => window.__app.look(60, 0)); await wait(1500); const aside = (await S(p)).aimed;
    await p.evaluate(() => window.__app.test({ recenter: true })); await wait(1100); const rc1 = await S(p); await wait(2500); const rc2 = await S(p); /* (the note stands in front for 1.8 s, and the numbers come once a second) */
    ok('Recenter: where you face becomes straight ahead (the middle tile in front again), a note says so and goes by itself, and the view is not thrown', !!mid && aside !== mid && rc2.aimed === mid && rc1.windows.open === 'Straight ahead set' && !rc2.windows.open && rc1.turnRate < 20, { mid, aside, after: rc2.aimed, note: rc1.windows.open, turnRate: rc1.turnRate });
    await p.evaluate(() => window.__app.test({ rest: true }));
    // Video: its tile opens the wall of videos (VR Portal's shelves, from the profile); a card plays it on the screen: a
    // player over each eye (YouTube's, here a stand-in), above its window; it moves the right way as the head turns;
    // Pause and Play; Sound on from the first player only (two would echo); played to its end, the next is chosen by
    // VR Portal's rule; Recenter brings the screen back in front; closing the screen goes back to the wall
    await p.evaluate(() => { window.__app.test({ close: true }); window.__app.look(0, 0); }); await wait(600);
    await p.evaluate(() => window.__app.test({ open: 'Video' })); await wait(1300); const wl = (await S(p)).wall;
    const away1 = (await S(p)).tilesAway;
    ok('Video: its tile opens the wall of videos, its Up next shelf from the profile (two lined up), each card with its picture', !!wl && wl.on && wl.cards === 2 && wl.thumbs === 2, wl);
    // the VR test room's five rules (capitals 2.3 degrees, things to pick 3 across, words within 90% of their place, a degree
    // between places, nothing more than 30 to the side, 15 up or 40 down), on the wall and then on the Video window
    const rule = (m) => m && m.caps >= 2.3 && m.smallest >= 3 && m.fit <= 0.9 && m.gap >= 1 && m.side <= 30 && m.highest <= 15 && m.lowest >= -40;
    ok('Video: the wall keeps the VR test room rules for words, targets, fit, gaps and the neck', rule(wl && wl.measure), wl && wl.measure);
    await p.evaluate(() => window.__app.test({ wall: 'card0' })); await p.waitForFunction(() => window.__app.stats.video && window.__app.stats.video.ready >= 2, null, { timeout: 15000 }).catch(() => {});
    await wait(1600);
    { const L = (await S(p)).windows.layout, b = L ? L.buttons : [];
      const m = L && { caps: Math.min(L.caps.body, L.caps.button), smallest: Math.min(...b.map((x) => Math.min(x.across, x.tall))), fit: Math.max(...b.map((x) => x.fit)), gap: Math.min(L.gapAcross, L.gapDown), side: Math.max(...b.map((x) => x.side)), highest: Math.max(...b.map((x) => x.pitch)), lowest: Math.min(...b.map((x) => x.pitch)) };
      ok('Video: its window keeps the same rules, its lowest button no more than 40 degrees down', rule(m), m); } /* (the players are hidden for half a second just after they appear: see video-page.js, relayer) */
    const lay = () => p.evaluate(() => [...document.querySelectorAll('#vidLayer > div')].map((e) => { const h = e.firstChild.getBoundingClientRect(), b = e.getBoundingClientRect(); return { vis: e.firstChild.style.visibility, cx: (h.left + h.right) / 2 - b.left, cy: (h.top + h.bottom) / 2, w: h.width, eyeW: b.width, H: innerHeight }; }));
    const v0 = await lay(); await p.evaluate(() => window.__app.look(10, 0)); await wait(700); const v1 = await lay(); await p.evaluate(() => window.__app.look(0, 0)); await wait(500);
    ok('Video: a player over each eye, on the screen, above the middle of the view, kept to its own eye', v0.length === 2 && v0.every((e) => e.vis === 'visible' && e.cx > 0 && e.cx < e.eyeW && e.cy < e.H / 2 && e.w > 50), v0);
    ok('Video: turning the head to the left moves the screen to the right in both eyes', v1.length === 2 && v1.every((e, i) => e.cx > v0[i].cx + 10), v1.map((e, i) => Math.round(e.cx - v0[i].cx)));
    const yt = () => p.evaluate(() => (window.__yt || []).map((y) => ({ muted: y.isMuted() })));
    await p.evaluate(() => window.__app.test({ choose: 'vid:play' })); await wait(1300); const paused = (await S(p)).video;
    await p.evaluate(() => window.__app.test({ choose: 'vid:play' })); await wait(300); await p.evaluate(() => window.__app.test({ choose: 'vid:sound' })); await wait(1300); const playing = (await S(p)).video, mutes = await yt();
    ok('Video: Pause and Play; Sound on gives sound from the first player only', paused.playing === false && playing.playing === true && playing.sound === true && mutes.length === 2 && !mutes[0].muted && mutes[1].muted, { paused: paused.playing, playing: playing.playing, mutes });
    const first = (await S(p)).video.id; await p.evaluate(() => window.__yt[window.__yt.length - 2].end()); await wait(1300); const nx = (await S(p)).video, loads = await p.evaluate(() => window.__ytLoads);
    ok('Video: played to its end, the next is chosen by VR Portal’s rule and loaded in both players', nx.advanced === 1 && nx.id !== first && loads.length === 2 && loads[0] === nx.id && loads[1] === nx.id, { first, next: nx.id, loads });
    await p.evaluate(() => window.__app.look(40, 0)); await wait(500); await p.evaluate(() => window.__app.test({ recenter: true })); await wait(2500); const rc = await lay();
    ok('Video: after a Recenter the screen is back in front, its players in both eyes', rc.length === 2 && rc.every((e) => e.vis === 'visible' && Math.abs(e.cx - e.eyeW / 2) < e.eyeW * 0.25), rc.map((e) => Math.round(e.cx - e.eyeW / 2)));
    await p.evaluate(() => window.__app.look(0, 0)); await wait(400);
    await p.evaluate(() => window.__app.test({ close: true })); await wait(1300);
    const gone = await p.evaluate(() => document.querySelectorAll('#vidLayer > div').length), back = (await S(p)).wall;
    ok('Video: closing the screen takes the players away and goes back to the wall', gone === 0 && !(await S(p)).video.on && back.on, { players: gone, wall: back.on });
    const away2 = (await S(p)).tilesAway; await p.evaluate(() => window.__app.test({ close: true })); await wait(1300); const away3 = (await S(p)).tilesAway;
    ok('Video: the tiles are put away while the wall or the screen is open, and come back when the wall closes', away1 === true && away2 === true && away3 === false, { wall: away1, backToWall: away2, closed: away3 });
    // the 3D viewer: its model in a window of its own (a glass frame with its name), the tiles put away meanwhile, its
    // buttons' window under the frame with its lowest button within 40 degrees down; all back as it was on closing
    await p.evaluate(() => { window.__app.test({ close: true }); window.__app.look(0, 0); }); await wait(600);
    await p.evaluate(() => window.__app.test({ open: '3D viewer' })); await p.waitForFunction(() => window.__app.stats.viewer && window.__app.stats.viewer.on && window.__app.stats.viewFrame, null, { timeout: 15000 }).catch(() => {}); await wait(1500);
    { const v = await S(p), low = v.windows && v.windows.layout ? Math.min(...v.windows.layout.buttons.map((x) => x.pitch)) : null;
      await p.evaluate(() => window.__app.test({ close: true })); await wait(1300); const after = await S(p);
      ok('3D viewer: the model in a window of its own, the tiles put away, its buttons within 40 degrees down; all back on closing', v.viewFrame && v.tilesAway && low != null && low >= -40 && !after.viewFrame && !after.tilesAway, { frame: v.viewFrame, away: v.tilesAway, lowest: low, after: [after.viewFrame, after.tilesAway] }); }
    // Settings, as VR Portal's: Camera picture 1080p asked of the camera that is open, Camera to the front (the room drawn at
    // the front camera's width), each kept under VR Portal's own name; then put back as they were
    await p.evaluate(() => { localStorage.removeItem('vrHomeCam1080'); window.__app.test({ close: true }); window.__app.test({ open: 'Settings' }); }); await wait(900);
    await p.evaluate(() => window.__app.test({ choose: 'set:hd' })); await wait(2000); await p.evaluate(() => window.__app.test({ choose: 'set:cam' })); await wait(3000);
    { const c = await p.evaluate(() => window.__app.camNow()), hd = await p.evaluate(() => localStorage.getItem('vrHomeCam1080'));
      await p.evaluate(() => window.__app.test({ choose: 'set:cam' })); await wait(3000); await p.evaluate(() => window.__app.test({ choose: 'set:hd' })); await wait(1500); const back = await p.evaluate(() => window.__app.camNow());
      ok('Settings: Camera picture 1080p and Camera front, kept under VR Portal’s names; back again after', c.front && c.across === 68 && hd === 'true' && !back.front && back.switches === 4, { then: c, hd, back }); }
    // Settings in sections (0.27.0, the owner: "it feels too cluttered"): a front page of four, Controls with its switches,
    // Hands off kept under VR Portal's name and said in the report, Status and About; every page keeps the test room's rules
    { const W = async () => (await S(p)).windows, rule2 = (L) => { const bt = L ? L.buttons : []; return !!L && Math.min(L.caps.body, L.caps.button) >= 2.3 && Math.min(...bt.map((x) => Math.min(x.across, x.tall))) >= 3 && Math.max(...bt.map((x) => x.fit)) <= 0.9 && Math.min(L.gapAcross, L.gapDown) >= 1; };
      await p.evaluate(() => { window.__app.test({ close: true }); window.__app.test({ open: 'Settings' }); }); await wait(900); const w0 = await W();
      await p.evaluate(() => window.__app.test({ choose: 'set:page:controls' })); await wait(1500); const w1 = await W();
      await p.evaluate(() => window.__app.test({ choose: 'set:hands' })); await wait(1300); const off = await p.evaluate(() => localStorage.getItem('vrHomeHands')), line = (await S(p)).setOpts || '';
      await p.evaluate(() => window.__app.test({ choose: 'set:hands' })); await wait(500); await p.evaluate(() => window.__app.test({ choose: 'set:status' })); await wait(1500); const w2 = await W();
      await p.evaluate(() => window.__app.test({ choose: 'set:page:about' })); await wait(400); await p.evaluate(() => window.__app.test({ choose: 'set:aboutapp' })); await wait(1500); const w3 = await W(), on = await p.evaluate(() => localStorage.getItem('vrHomeHands'));
      await p.evaluate(() => window.__app.test({ close: true })); await wait(400);
      ok('Settings: a front page of four sections, Controls with its switches, Hands off kept and reported, Status and About; each keeps the room rules', w0.open === 'Settings' && w0.layout.buttons.length <= 5 && w1.layout.buttons.length === 6 && off === 'false' && /hands off/.test(line) && on === 'true' && w2.open === 'Status' && w3.open === 'About' && [w0, w1, w2, w3].every((w) => rule2(w.layout)), { pages: [w0, w1, w2, w3].map((w) => w.open + ' ' + (w.layout ? w.layout.buttons.length : 0)), off, on, line }); }
    // a tool made here has the room to itself (0.28.0, the owner: "in their own windows without the tiles"): the tiles step away
    // while Blocks or Objects is open, come back on Close, and stay for the home's own windows (Settings)
    { const away = async (n) => { await p.evaluate((n) => window.__app.test({ open: n }), n); await wait(1500); const a = (await S(p)).tilesAway; await p.evaluate(() => window.__app.test({ close: true })); await wait(1200); return [a, (await S(p)).tilesAway]; };
      const bl = await away('Objects'), ob = await away('Bird tracker'), st = await away('Settings');
      ok('a tool (Objects, Bird tracker) has the room to itself: the tiles step away while it is open and come back on Close; not for Settings', bl[0] === true && bl[1] === false && ob[0] === true && ob[1] === false && st[0] === false, { objects: bl, birds: ob, settings: st }); }
    // Settings > Layout: the Wall (VR Portal's arrangement, made here) and back to the rows, every tile where it was; kept as vrHomeLayout
    await p.evaluate(() => window.__app.look(0, 0)); await wait(1300); const rowAim = (await S(p)).aimed;
    await p.evaluate(() => window.__app.test({ choose: 'set:layout' })); await p.evaluate(() => window.__app.test({ close: true })); await wait(1300); const wl2 = (await S(p)).layout, kept1 = await p.evaluate(() => localStorage.getItem('vrHomeLayout'));
    await p.evaluate(() => window.__app.test({ open: 'Settings' })); await wait(700); await p.evaluate(() => window.__app.test({ choose: 'set:layout' })); await p.evaluate(() => window.__app.test({ close: true })); await wait(1300); const back2 = await S(p);
    ok('Settings: Layout Wall sets every tile on the wall (none left out, the clock drawn), and Rows puts them back; kept as VR Portal keeps it', wl2 && wl2.on && wl2.hidden === 0 && !!wl2.clock && kept1 === '"wall"' && !back2.layout.on && back2.aimed === rowAim, { wall: wl2, kept: kept1, rowsAim: [rowAim, back2.aimed] });
    await p.evaluate(() => window.__app.test({ close: true })); await wait(500);
    // Try-out: this rebuild's list, one thing at a time; an answer is kept and goes out in the report's line
    await p.evaluate(() => window.__app.test({ open: 'Try-out' })); await wait(1500);
    await p.evaluate(() => window.__app.test({ choose: 'try:keep' })); await wait(300); await p.evaluate(() => window.__app.test({ choose: 'try:skip' })); await wait(300); await p.evaluate(() => window.__app.test({ choose: 'try:remove' })); await wait(1300);
    const tk = await p.evaluate(() => JSON.parse(localStorage.getItem('vrwgTryout') || 'null'));
    // Self-test, sped up as VR Portal's checks speed it: every step run and measured, the window says it is done
    await p.evaluate(() => window.__app.test({ selftestFast: true })); await p.evaluate(() => window.__app.test({ open: 'Self-test' })); await wait(800); await p.evaluate(() => window.__app.test({ choose: 'self:run' }));
    await p.waitForFunction(() => (window.__app.stats.selftest || []).length >= 10 && window.__app.stats.windows && window.__app.stats.windows.open === 'Self-test', null, { timeout: 40000 }).catch(() => {});
    const st = (await S(p)).selftest || [];
    ok('Self-test: a bot goes through the home, each scene, the 3D viewer and Blocks, and measures each (its figures in the report)', st.length >= 10 && st.slice(1).every((l) => /: \d+ pictures a second, \d+% late, worst gap \d+ ms/.test(l)) && st.slice(1).every((l) => !/: 0 pictures a second/.test(l)) && /Blocks/.test(st.join(' ')), st.slice(0, 3).concat(st.length > 3 ? ['...', st[st.length - 1]] : []));
    // Room measure: a pinch on the floor marks a corner at the distance the eye height and the angle give; a pinch level
    // with the eyes marks nothing; the marks are kept under VR Portal's own name
    await p.evaluate(() => { localStorage.removeItem('vrRoom'); window.__app.test({ close: true }); window.__app.look(0, 0); }); await wait(600);
    await p.evaluate(() => window.__app.test({ open: 'Room measure' })); await wait(1000);
    for (const [y, pi] of [[30, -35], [-30, -35], [-30, -20], [0, 10]]) { await p.evaluate(([y, pi]) => window.__app.look(y, pi), [y, pi]); await wait(600); await p.mouse.click(426, 196); await wait(500); }
    const roomKept = await p.evaluate(() => JSON.parse(localStorage.getItem('vrRoom') || 'null')), want = +(1.2 / Math.tan((35 * Math.PI) / 180)).toFixed(2);
    ok('Room measure: a pinch on the floor marks a corner (1.2 m eye height, 35 degrees down: ' + want + ' m), one level with the eyes marks nothing, and the marks are kept', !!roomKept && roomKept.pts.length === 3 && Math.abs(roomKept.pts[0].d - want) < 0.02 && roomKept.pts[2].d > roomKept.pts[0].d, roomKept && roomKept.pts.map((q) => q.d));
    // Paint: VR Portal's own, with no window of its own. The sheet floats 1.5 m ahead, a little below the line of sight; where a
    // point of it lies (its board is 1200 by 890 points, 1.5 m wide) gives the head's turn that aims at it. A held pinch draws
    // (the checks' hook holds one with no hand), and letting go on a tool picks it; the viewer's button picks a tool at once.
    await p.evaluate(() => { window.__app.test({ close: true }); window.__app.look(0, 0); }); await wait(800);
    const PA = (bx, by) => { const x = (bx / 1200 - 0.5) * 1.5, y = (0.5 - by / 890) * (1.5 * 890 / 1200), a = -0.03, c = [0, 1.5 * Math.sin(a), -1.5 * Math.cos(a)], up = [0, Math.cos(a), Math.sin(a)], q = [c[0] + x, c[1] + y * up[1], c[2] + y * up[2]];
      return [Math.atan2(-q[0], -q[2]) * 180 / Math.PI, Math.atan2(q[1], Math.hypot(q[0], q[2])) * 180 / Math.PI]; }; /* (board point -> [yaw, pitch] in degrees, left and up positive) */
    const aimAt = async (bx, by) => { const [y, pi] = PA(bx, by); await p.evaluate(([y, pi]) => window.__app.look(y, pi), [y, pi]); await wait(450); };
    const PS = async () => { await wait(1100); return (await S(p)).paint; };
    await p.evaluate(() => window.__app.test({ open: 'Paint' })); await wait(1500);
    const pa0 = await PS(), win0 = (await S(p)).windows;
    ok("Paint: the tile opens VR Portal's own sheet (it says it is on, nothing drawn yet) and the ring is on it", pa0 && pa0.on && pa0.strokes === 0 && pa0.opened === 1, pa0);
    await aimAt(300, 300); await p.evaluate(() => window.__app.test({ pinch: true })); await wait(300);
    for (const bx of [380, 460, 540, 620]) { await aimAt(bx, 300 + (bx % 3) * 40); }
    await p.evaluate(() => window.__app.test({ pinch: false })); const pa1 = await PS();
    ok('Paint: a pinch held while the head turns draws a stroke', pa1.strokes === 1 && pa1.drawn === 1, pa1);
    await p.evaluate(() => window.__app.test({ pinch: true })); await wait(300); await aimAt(300, 500); await aimAt(500, 520); await p.evaluate(() => window.__app.test({ pinch: false })); const pa2 = await PS();
    await aimAt(250 + 113, 845); await p.mouse.click(426, 196); const pa3 = await PS(); /* (the Undo tool: its middle) */
    ok("Paint: Undo (picked by the viewer's button) takes away the last stroke", pa2.strokes === 2 && pa3.strokes === 1, [pa2.strokes, pa3.strokes]);
    await aimAt(486 + 113, 845); await p.mouse.click(426, 196); const pa4 = await PS(); /* (the Clear tool) */
    ok('Paint: Clear empties the sheet', pa4.strokes === 0 && pa4.on, pa4);
    await aimAt(958 + 113, 845); await p.mouse.click(426, 196); const pa5 = await PS(); /* (the Close tool) */
    ok('Paint: its Close tool puts the sheet away, and the report counts what was done', pa5.on === false && pa5.drawn === 2 && pa5.opened === 1, pa5);
    await p.evaluate(() => { window.__app.test({ pinch: null }); window.__app.look(0, 0); }); await wait(500);
    await p.evaluate(() => window.__app.stop()); const lines = (await p.evaluate(() => document.getElementById('txt').value)).split(String.fromCharCode(10)), rep = lines.find((l) => l.startsWith('Blocks:')) || '', tl = lines.find((l) => l.startsWith('Try-out:')) || '';
    ok('Blocks: the table goes with its window, and the report counts what was done', !shut.on && shut.count === 4 && /opened 1 times; 4 placed, 1 removed, 2 undone; 4 on the table/.test(rep), { on: shut.on, rep });
    ok('Try-out: an answer is kept on the phone (apart from VR Portal’s) and goes out in the report', !!tk && Object.keys(tk.said).length === 2 && /^Try-out: answered 2 of \d+ :: keep: [\w-]+ \| remove: [\w-]+$/.test(tl), { kept: tk && tk.said, line: tl });
    // a page that opens on its own (the HVAC calculator): its window offers Open, which leaves for that page
    await p.route('**/hvac-tools/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>HVAC</title>the calculator' }));
    await p.waitForFunction(() => window.__app.ready(), null, { timeout: 90000 }); /* (the drawing thread made again after Stop: ready before Start, or the window asked for is not made) */
    await p.click('#go'); await p.evaluate(() => window.__app.look(0, 0)); await wait(1500);
    await p.evaluate(() => window.__app.test({ open: 'HVAC' }));
    await p.waitForFunction(() => window.__app.stats.windows && window.__app.stats.windows.open, null, { timeout: 15000 }).catch(() => {}); /* (after a restart the numbers come once a second, later on GitHub's slower machine) */
    const hw = ((await S(p)).windows || {}).open;
    await p.evaluate(() => window.__app.test({ choose: 'page:open' }));
    const went = await p.waitForURL(/hvac-tools\/calc\//, { timeout: 8000 }).then(() => true, () => false);
    ok('a page that opens on its own (the HVAC calculator): its window offers Open, which leaves for that page', hw === 'HVAC calculator' && went, { window: hw, url: p.url().replace(base, '') });
    await ctx.close(); }

  // ---- 5. a headset (Meta Quest, a made-up one): tests/quest.test.cjs ----
  try { await require('./quest.test.cjs')(b, base, errs); } catch (e) { ok('the headset part ran to its end', false, e.message); }

  ok('no error on any page', errs.length === 0, errs.slice(0, 3).join(' | ') || null);
  await b.close(); srv.close();
  process.exit(done('quick checks', t0) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
