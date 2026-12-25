// VR Portal in a standalone headset (0.29.0, Meta Quest), with a made-up one: Meta's own Immersive Web Emulation Runtime
// (iwer, MIT, pinned) stands in for a Quest 3, its two Touch controllers and its hands. It shows that Enter VR opens the
// session, that both eyes are drawn, that the room shows where nothing is drawn, that pointing, the buttons, the tools and
// Recenter work, and that leaving comes back to the page and Enter VR opens it again. It does not show how it looks or how
// fast it is on a real Quest: nothing here ran on one.
// By itself: node tests/quest.test.cjs. It is also the last part of the quick set. Where jsDelivr cannot be reached, set
// NPM_DIR (a node_modules folder with iwer@2.10.0 and three@0.178.0 in it).
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { root, serve, browser, ok, done, wait } = require('./lib.cjs');
const SHA = 'fa686037e908e1434cb24db9d9a1facf56018f0f2e3acab8438dd0779786c1f7';
module.exports = async (b, base, errs) => {
  const { deviceOf } = await import('data:text/javascript,' + encodeURIComponent(fs.readFileSync(path.join(root, 'src/xr.js'), 'utf8')));
  const X = (q) => 'Mozilla/5.0 (X11; Linux x86_64; ' + q + ') AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/140.0.0.0 VR Safari/537.36', D = [deviceOf(X('Quest 3')), deviceOf(X('Quest 2')), deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), deviceOf('Mozilla/5.0 (Windows NT 10.0)')].join(', ');
  ok('headset: a Quest, an iPhone and a computer are told apart', D === 'Meta Quest 3 or 3S, Meta Quest 2, iPhone, a computer', D);
  const code = process.env.NPM_DIR ? fs.readFileSync(path.join(process.env.NPM_DIR, 'iwer/build/iwer.min.js')) : Buffer.from(await (await fetch('https://cdn.jsdelivr.net/npm/iwer@2.10.0/build/iwer.min.js')).arrayBuffer());
  if (!ok('headset: the made-up one is the pinned one', crypto.createHash('sha256').update(code).digest('hex') === SHA)) return;
  const big = process.env.SHOTS, ctx = await b.newContext({ viewport: big ? { width: 1800, height: 900 } : { width: 600, height: 300 } }), p = await ctx.newPage(); p.on('pageerror', (e) => { errs.push(e.message); if (big) console.log(e.stack); }); if (big) p.on('console', (c) => c.type() === 'error' && console.log(c.text().slice(0, 300)));
  try {
    await p.addInitScript({ content: code.toString('utf8') });
    await p.addInitScript(() => { const d = new IWER.XRDevice(IWER.metaQuest3); d.installRuntime({ forceInstall: true }); d.stereoEnabled = true; d.ipd = 0.063; window.__quest = d;
      // a real headset hands out a picture of its own to draw into; the made-up one gives the page's canvas (null), which
      // three.js cannot take, so it gets a picture here, which the checks can also read back
      Object.defineProperty(XRWebGLLayer.prototype, 'framebuffer', { get() { if (this.__fb) { this.__gl.finish(); return this.__fb; }
        const gl = document.getElementById('view').getContext('webgl2'), w = this.framebufferWidth, h = this.framebufferHeight, was = [gl.getParameter(gl.FRAMEBUFFER_BINDING), gl.getParameter(gl.TEXTURE_BINDING_2D)], t = gl.createTexture(), f = gl.createFramebuffer();
        gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, was[0]); gl.bindTexture(gl.TEXTURE_2D, was[1]); this.__fb = f; this.__gl = gl;
        window.__eyes = () => { const a = new Uint8Array(w * h * 4), k = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, k); return { a, w, h }; };
        return f; } }); });
    await p.goto(base + '/?xr=1'); await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 90000 });
    ok('headset: the start page says Enter VR, with the headset\'s own words', (await p.textContent('#go')) === 'Enter VR' && await p.isVisible('#xrWords') && !(await p.isVisible('#phoneWords')));
    await p.click('#go');
    const until = (f, a) => p.waitForFunction(f, a, { timeout: 15000 }).then(() => true, () => false), st = () => p.evaluate(() => window.__app.stats);
    const shot = async (name) => { if (!big) return; await wait(700); const u = await p.evaluate(() => { const { a, w, h } = window.__eyes(), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = new ImageData(w, h); for (let y = 0; y < h; y++) im.data.set(a.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      for (let i = 0; i < im.data.length; i += 4) { const k = 1 - im.data[i + 3] / 255; im.data[i] += 96 * k; im.data[i + 1] += 88 * k; im.data[i + 2] += 80 * k; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); return c.toDataURL(); }); fs.writeFileSync(path.join(big, name + '.png'), Buffer.from(u.split(',')[1], 'base64')); }; /* (the room behind: a plain grey-brown) */
    ok('headset: the session opens and draws each eye', await until(() => window.__quest.activeSession && window.__app.stats.xr && window.__app.stats.xr.w > 0), (await st()).xr);
    // the picture: the tiles drawn, the two eyes not the same, and the room left clear between them
    const look = () => p.evaluate(() => { const { a, w, h } = window.__eyes(), half = w / 2; let drawn = 0, clear = 0, dim = 0, diff = 0, n = 0; for (let y = 0; y < h; y += 2) for (let x = 0; x < half; x += 2) { const i = (y * w + x) * 4, j = i + half * 4; n++; if (a[i + 3] > 250) drawn++; else if (a[i + 3] < 5) clear++; else if (a[i + 3] > 140 && a[i + 3] < 190) dim++; if (Math.abs(a[i] - a[j]) + Math.abs(a[i + 1] - a[j + 1]) > 24) diff++; } return { drawn: +(drawn / n).toFixed(2), clear: +(clear / n).toFixed(2), dim: +(dim / n).toFixed(2), diff }; });
    const e = await look(); ok('headset: the tiles stand in your own room, each eye from its own place', e.drawn > 0.02 && e.clear > 0.4 && e.diff > 100, e); await shot('q1-tiles');
    // the hands: a controller turned to a spot (metres from where the head began)
    const frames = (n = 4) => p.evaluate((k) => new Promise((r) => { const f = () => (--k < 0 ? r() : window.__quest.activeSession.requestAnimationFrame(f)); f(); }), n);
    const point = (h, at, kind = 'controllers') => p.evaluate(([h2, a, k]) => { const c = window.__quest[k][h2], q0 = c.position, d = [a[0] - q0.x, 1.6 + a[1] - q0.y, a[2] - q0.z], l = Math.hypot(...d), [x, y, z] = d.map((v) => v / l), w = 1 - z, q = [y, -x, 0, w], m = Math.hypot(...q); c.quaternion.set(q[0] / m, q[1] / m, 0, w / m); }, [h, at, kind]);
    const setB = (h, id, v) => p.evaluate(([h2, i, v2]) => window.__quest.controllers[h2].updateButtonValue(i, v2), [h, id, v]), press = async (h, id) => { await setB(h, id, 1); await frames(); await setB(h, id, 0); await frames(); };
    const tile = (col, row, r = 1.5) => { const y = (col - 1.5) * 16.2 * Math.PI / 180, q = (0.5 - row) * 11.6 * Math.PI / 180; return [Math.sin(y) * Math.cos(q) * r, Math.sin(q) * r, -Math.cos(y) * Math.cos(q) * r]; }, opened = (n) => until((k) => (window.__app.stats.windows || {}).open === k, n);
    await p.evaluate(() => { const c = window.__quest.controllers; c.right.position.set(0.2, 1.25, -0.35); c.left.position.set(-0.2, 1.25, -0.35); });
    await point('left', [-2, 1.5, -1]); await point('right', tile(1, 0)); ok('headset: a controller points at a tile while the head looks straight ahead', await until(() => window.__app.stats.aimed === 'Blocks' && window.__app.stats.xr.beam), (await st()).aimed); await shot('q2-point');
    await press('right', 'trigger'); ok('headset: the trigger opens it', await opened('Blocks'), (await st()).windows.open);
    // Blocks: the line meets the table; the trigger puts a block down
    const n0 = (await st()).blocks.count; await point('right', [0, -0.75, -0.95]); await frames(8); await press('right', 'trigger'); ok('headset: a block is put where the controller points', await until((n) => window.__app.stats.blocks.count === n + 1, n0), (await st()).blocks); await shot('q3-blocks');
    await press('right', 'b-button'); ok('headset: B goes back to the tiles', await until(() => !window.__app.stats.windows.open && !window.__app.stats.tilesAway && !window.__app.stats.blocks.on));
    // the other hand takes over by its trigger; Paint is drawn with the trigger held
    await point('right', [2, 1.5, -1]); await point('left', tile(2, 0)); await press('left', 'trigger'); ok('headset: the other controller takes over with its trigger', await until(() => window.__app.stats.xr.hand === 'left' && window.__app.stats.paint.on), (await st()).xr.hand);
    await wait(500); await point('left', [-0.2, 0.15, -1.5]); await frames(); await setB('left', 'trigger', 1); for (const x of [-0.15, -0.05, 0.05, 0.15, 0.25]) { await point('left', [x, 0.15 + Math.abs(x), -1.5]); await frames(3); } await setB('left', 'trigger', 0); await frames();
    ok('headset: Paint draws with the trigger held', await until(() => window.__app.stats.paint.drawn >= 1), (await st()).paint); await shot('q4-paint'); await press('left', 'y-button'); ok('headset: Y goes back too', await until(() => !window.__app.stats.paint.on && !window.__app.stats.tilesAway));
    // the 3D viewer: a model turned by the hand
    await point('left', tile(0, 0)); await press('left', 'trigger'); await opened('3D viewer'); await until(() => window.__app.stats.viewer.on); await wait(1500); await point('left', [0, 0.08, -1.1]); await frames(); await setB('left', 'trigger', 1); await frames(); await point('left', [0.3, 0.08, -1.1]); await frames(); await setB('left', 'trigger', 0);
    ok('headset: a model is taken hold of and turned', await until(() => window.__app.stats.viewer.turned >= 1), (await st()).viewer); await shot('q5-viewer'); await press('left', 'y-button'); await until(() => !window.__app.stats.tilesAway);
    // Room measure: the floor's own height from the headset (1.6 m here), a mark 2 m ahead
    await point('left', tile(3, 0)); await press('left', 'trigger'); await opened('Room measure'); await point('left', [1.4, -1.6, -1.6]); await frames(); await press('left', 'trigger'); const far = await until(() => window.__app.stats.room.marks >= 1); const pt = await p.evaluate(() => JSON.parse(localStorage.getItem('vrRoom')));
    ok('headset: Room measure marks the floor where you point', far && Math.abs(pt.h - 1.6) < 0.05 && Math.abs(pt.pts[0].x - 1.4) < 0.08 && Math.abs(pt.pts[0].z + 1.6) < 0.08, pt); await shot('q6-room'); await press('right', 'b-button');
    // the menu button: Settings; then the surroundings, dimmed and black
    await press('left', 'x-button'); ok('headset: X opens Settings', await opened('Settings')); await shot('q7-settings'); await press('left', 'x-button'); await until(() => !window.__app.stats.windows.open);
    const bg = async (id) => { await p.evaluate((i) => window.__app.test({ choose: i }), id); await wait(400); await frames(8); return look(); };
    await p.evaluate(() => window.__app.test({ open: 'Surroundings' })); const dim = await bg('dim'), scene = await bg('scene'); await shot('q8-scene'); const black = await bg('black'), mine = await bg('room');
    ok('headset: Dimmed darkens the room, a scene and Black hide it, My room shows it', dim.dim > 0.3 && scene.clear + scene.dim < 0.01 && black.clear + black.dim < 0.01 && mine.clear > 0.3, { dim, scene, black, mine }); await p.evaluate(() => window.__app.test({ close: true }));
    // turning by the stick, and straight ahead set again
    await p.evaluate(() => { window.__quest.controllers.right.updateAxes('thumbstick', 1, 0); }); await frames(20); await p.evaluate(() => { window.__quest.controllers.right.updateAxes('thumbstick', 0, 0); }); ok('headset: the stick turns everything 45 degrees at a push, once', await until(() => window.__app.stats.xr.turns === 1 && Math.abs(window.__app.stats.xr.yaw + 45) < 2), (await st()).xr.yaw);
    await p.evaluate(() => { window.__quest.position.x += 0.5; }); await frames(6); await p.evaluate(() => window.__app.test({ recenter: true })); ok('headset: Recenter sets straight ahead, and the middle, where you are', await until(() => { const x = window.__app.stats.xr; return x.recenters === 1 && Math.abs(x.yaw) < 2 && Math.abs(x.x) < 0.02; }), (await st()).xr); await p.evaluate(() => { window.__quest.position.x -= 0.5; }); await frames(6); await p.evaluate(() => window.__app.test({ recenter: true })); await wait(2300);
    // bare hands
    await p.evaluate(() => { const q = window.__quest; q.primaryInputMode = 'hand'; q.hands.left.position.set(-0.2, 1.25, -0.35); q.hands.right.position.set(0.2, 1.25, -0.35); }); await point('left', [-2, 1.5, -1], 'hands'); await point('right', tile(1, 0), 'hands'); const pinch = async (h) => { await p.evaluate((k) => window.__quest.hands[k].updatePinchValue(1), h); await frames(); await p.evaluate((k) => window.__quest.hands[k].updatePinchValue(0), h); await frames(); };
    await pinch('right'); ok('headset: with the controllers put down, a hand points and its pinch picks', await opened('Blocks') && (await st()).xr.scheme === 'hands', [(await st()).xr.scheme, (await st()).windows.open]); await shot('q9-hands');
    await p.evaluate(() => window.__quest.activeSession.end()); await p.waitForFunction(() => !document.getElementById('panel').hidden, null, { timeout: 10000 }).catch(() => {});
    const rep = await p.inputValue('#txt'); ok('headset: leaving comes back to the page, with its line in the report', /Headset \(WebXR\): each eye \d+x\d+.*controls: hands/.test(rep) && /Device: /.test(rep), (rep.match(/Headset.*/) || [])[0]);
    await p.evaluate(() => document.body.prepend(document.getElementById('view'))); /* (the made-up headset puts the canvas back last on the page, over the buttons; a real one never moves it) */
    await p.click('#go'); ok('headset: Enter VR opens it a second time', await until(() => window.__quest.activeSession && window.__app.stats.xr && window.__app.stats.pictures > 0));
  } finally { await ctx.close(); }
};
if (require.main === module) (async () => { const t0 = Date.now(), { srv, base } = await serve(), b = await browser(), errs = [];
  try { await module.exports(b, base, errs); } catch (e) { ok('the headset part ran to its end', false, e.stack); } ok('no errors on the page', errs.length === 0, errs.slice(0, 3).join(' | ') || null); await b.close(); srv.close(); process.exit(done('headset checks', t0) ? 1 : 0); })();
