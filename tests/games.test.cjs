// The games set (node tests/games.test.cjs): VR Portal's games played here, through the adapter (src/games.js), one at
// a time. Needs each game's folder beside this one (../Zombie-Siege-VR) and VR Portal's (../VR-Portal: its engine, used
// in place of the site's copy as the game's own driver does, and its stand-in hand finder), or their places in
// GAMES_DIR and VRP_DIR (as on GitHub).
//   Zombie Siege: its tile's window offers Play; the game starts by itself in the frame, with no start page, finding
//   its host; the rebuild draws nothing meanwhile; looking down at your feet for a second and a half comes home, and
//   the rebuild draws again; the game's own Exit comes home too; the report names what was played.
//   Each other game that is beside this folder (Sailing and Sky inside VR Portal, the Atlas, Skeet VR, Fruit Slicer):
//   Play starts it, it says by itself that it is running (not shown only by the 15 s fallback), and looking down
//   comes home. A game that is not beside this folder is said, not failed.
'use strict';
const path = require('path'), fs = require('fs');
const { root, serve, browser, ok, done, wait } = require('./lib.cjs');
const t0 = Date.now(), VRP = process.env.VRP_DIR || path.join(root, '..', 'VR-Portal'), GAMES = process.env.GAMES_DIR || path.join(root, '..');
const ZOMBIE = path.join(GAMES, 'Zombie-Siege-VR');
const OTHERS = [['Sailing', null, path.join(VRP, 'apps', 'sail')], ['Sky', null, path.join(VRP, 'apps', 'sky')], ['Planetary Atlas', '/planetary-atlas-v15mk2/', path.join(GAMES, 'planetary-atlas-v15mk2')], ['Skeet VR', '/Skeet-Game/', path.join(GAMES, 'Skeet-Game')], ['Fruit Slicer', '/VR-FruitSlicer/', path.join(GAMES, 'VR-FruitSlicer')]];
for (const [what, f] of [['VR Portal', path.join(VRP, 'v1', 'vr-engine.js')], ['Zombie Siege', path.join(ZOMBIE, 'index.html')]]) if (!fs.existsSync(f)) { console.log('FAIL ' + what + ' is not beside this folder (' + f + ')'); process.exit(1); }

(async () => {
  const map = { '/': root, '/VR-Portal/': VRP, '/Zombie-Siege-VR/': ZOMBIE }; for (const [, at, dir] of OTHERS) if (at && fs.existsSync(path.join(dir, 'index.html'))) map[at] = dir;
  const { srv, base } = await serve(map), b = await browser(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 852, height: 393 }, permissions: ['camera'] }), p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (c) => { if (c.type() === 'error' && !/favicon/i.test(c.text())) errs.push(c.text().slice(0, 200)); });
  await p.route('**/VR-Portal/v1/vr-engine.js', (r) => r.fulfill({ path: path.join(VRP, 'v1', 'vr-engine.js'), contentType: 'text/javascript' })); /* (this checkout's engine, as the game's own driver uses it) */
  let ownFinder = 0; p.on('request', (q) => { if (/vision_bundle|hand_landmarker\.task/.test(q.url()) && q.frame() !== p.mainFrame()) ownFinder++; }); /* (a game loading a hand finder of its own) */
  await p.route('**/vision_bundle.mjs*', (r) => r.fulfill({ path: path.join(VRP, 'tests', 'fake-hands-v2.mjs'), contentType: 'text/javascript' })); /* (the game's own hand finder: VR Portal's stand-in) */
  await p.addInitScript(() => { window.__fake = { on: false, pinch: false }; });
  await p.goto(base + '/?auto=1&fakehand=1'); await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 90000 });
  await p.click('#go'); await p.evaluate(() => { window.__app.handOff(); window.__app.look(0, 40); }); await wait(2500);
  const S = () => p.evaluate(() => window.__app.stats);
  const zframe = () => p.frames().find((f) => /Zombie-Siege-VR/.test(f.url()));
  const play = async () => {
    await p.evaluate(() => window.__app.test({ open: 'Zombie Siege' })); await p.waitForFunction(() => window.__app.stats.windows && window.__app.stats.windows.open === 'Zombie Siege', null, { timeout: 4000 }).catch(() => {}); /* (the window's state comes once a second) */
    const w = (await S()).windows; await p.evaluate(() => window.__app.test({ choose: 'game:play' }));
    let f = null; for (let k = 0; k < 80 && !f; k++) { const c = zframe(); if (c && await c.evaluate(() => !!(window.__zombie && window.__zombie.S.on)).catch(() => false)) f = c; else await wait(250); }
    return { w, f };
  };
  // ---- Zombie Siege: Play, and home by looking down ----
  const r0 = await S(); await wait(2500); const r1 = await S(), rate = r1.pictures - r0.pictures; /* (how many this machine draws in 2.5 s: GitHub's draws in software, a few a second) */
  { const { w, f } = await play();
    ok('the Zombie Siege tile\'s window offers Play', w && w.open === 'Zombie Siege', w && w.open);
    ok('Play starts the game by itself inside the frame, with no start page and nothing asked', !!f);
    if (f) {
      const st = await f.evaluate(() => ({ phase: window.__zombie.S.phase, host: !!VRE.host, setup: document.getElementById('setup').hidden, video: !!(VRE.host && VRE.host.video), audio: !!(VRE.host && VRE.host.audio) }));
      ok('it plays on the rebuild\'s own camera picture, with its sound lent', st.phase === 'play' && st.host && st.setup && st.video && st.audio, st);
      await wait(1500); const s1 = await S(); await wait(2000); const s2 = await S();
      ok('meanwhile the rebuild draws nothing (the game has the phone)', s2.pictures - s1.pictures < 10, { before: s1.pictures, after: s2.pictures });
      await p.screenshot({ path: path.join(require('os').tmpdir(), 'vrwgpu-zombie.png') });
      const vf = await p.evaluate(() => window.__app.viewFrom());
      ok("the Webcam's 'what you see' is the game's own picture while it plays", vf === 'game', vf);
      await p.evaluate(() => window.__app.look(0, -60)); await wait(2300);
      const back = await p.evaluate(() => ({ host: !!window.__app.host(), frames: document.querySelectorAll('iframe').length, hostObj: !!window.VRE_HOST }));
      const vf2 = await p.evaluate(() => window.__app.viewFrom());
      ok("back home, the Webcam's 'what you see' is the home again", vf2 === 'home', vf2);
      ok('looking down at your feet for a second and a half comes home: the frame and the host are gone', !back.host && back.frames === 0 && !back.hostObj, back);
      await p.evaluate(() => window.__app.look(0, 40)); const s3 = await S(); await wait(2500); const s4 = await S();
      ok('back home, the rebuild draws again, at least half as fast as before the game', s4.pictures - s3.pictures >= Math.max(5, rate / 2), { before: s3.pictures, after: s4.pictures, beforeTheGame: rate });
    } }
  // ---- Zombie Siege, with the rebuild's hand finder lent: the stand-in hand back on ----
  { await p.evaluate(() => window.__app.handOn()); const own0 = ownFinder; const { f } = await play();
    if (f) { await wait(3000);
      const z = await f.evaluate(() => ({ found: window.__zombie.S.handFound || 0, looks: window.__zombie.S.handLooks || 0, lent: !!(VRE.host && VRE.host.hands) }));
      const l = await p.evaluate(() => window.__app.lent());
      ok('the game is lent the rebuild\'s hand finder and sees the hand through it', z.lent && z.found > 5 && l.found > 5, { game: z, lent: l });
      ok('the game loads no hand finder of its own', ownFinder === own0, { loads: ownFinder - own0 });
      await f.evaluate(() => document.getElementById('leave').click()).catch(() => {}); await wait(1500); }
    else ok('the game is lent the rebuild\'s hand finder and sees the hand through it', false, 'it did not start');
    await p.evaluate(() => window.__app.handOff()); }
  // ---- Zombie Siege: home by the game's own Exit ----
  { const { f } = await play();
    if (f) { await f.evaluate(() => document.getElementById('leave').click()).catch(() => {}); await wait(1500); }
    const back = await p.evaluate(() => ({ host: !!window.__app.host(), frames: document.querySelectorAll('iframe').length }));
    ok('the game\'s own Exit comes home too', !!f && !back.host && back.frames === 0, back); }
  // ---- each other game beside this folder ----
  for (const [name, , dir] of OTHERS) {
    if (!fs.existsSync(path.join(dir, 'index.html'))) { console.log('  (' + name + ' is not beside this folder: not played here)'); continue; }
    if (!/VRE_HOST|vr-engine\.js/.test(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'))) { console.log('  (' + name + ' beside this folder is a copy too old to run inside a home: not played here)'); continue; }
    await p.evaluate((n) => window.__app.test({ open: n }), name); await p.waitForFunction((n) => window.__app.stats.windows && window.__app.stats.windows.open && n.startsWith(window.__app.stats.windows.open.slice(0, 5)), name, { timeout: 4000 }).catch(() => {});
    await p.evaluate(() => window.__app.test({ choose: 'game:play' }));
    await p.waitForFunction(() => { const g = window.__app.host(); return g && g.shown; }, null, { timeout: 20000 }).catch(() => {});
    const g = await p.evaluate(() => { const g = window.__app.host(); return g && { shown: g.shown, readyMs: g.readyMs, name: g.name }; });
    ok(name + ': Play starts it inside the frame and it says by itself that it is running', !!(g && g.shown && g.readyMs >= 0 && g.readyMs < 14900), g);
    const down = await p.evaluate(() => { const g = window.__app.host(); return !g || g.lookDown; }); /* (a game where looking down is part of play, as the Sky, turns that way off: then the button is held) */
    if (down) { await p.evaluate(() => window.__app.look(0, -60)); await wait(2300); }
    else { await p.evaluate(() => { const w = document.querySelector('iframe').contentWindow; w.dispatchEvent(new w.PointerEvent('pointerdown', { bubbles: true })); }); await wait(2000); }
    const back = await p.evaluate(() => ({ host: !!window.__app.host(), frames: document.querySelectorAll('iframe').length }));
    ok(name + (down ? ': looking down comes home' : ': it turned looking down off, and holding the button comes home'), !back.host && back.frames === 0, back);
    await p.evaluate(() => window.__app.look(0, 40)); await wait(800);
  }
  // ---- Zombie Siege with a gun for each hand: the two-hand finder lent, with its look for hands held apart ----
  // (Fruit Slicer's "Both hands" would do as well, but Fruit Slicer brings back its saved blade only in the iPhone app)
  { await p.evaluate(() => { localStorage.removeItem('zombieVRBoth'); localStorage.setItem('zombieVRGuns', 'true'); window.__app.handOn(); }); const own0 = ownFinder;
    await p.evaluate(() => window.__app.test({ open: 'Zombie Siege' })); await wait(1200); await p.evaluate(() => window.__app.test({ choose: 'opt:zombieVRBoth' })); await wait(500); /* (chosen on the game's window, as on VR Portal's card) */
    const kept = await p.evaluate(() => localStorage.getItem('zombieVRBoth'));
    ok('the game\'s own choices are on its window: "Both hands" picked there is kept under the name the game reads', kept === 'true', { zombieVRBoth: kept });
    const { f } = await play(); if (f) await wait(3000);
    const z = f ? await f.evaluate(() => { const H = VRE.host && VRE.host.hands2; return { lentTwo: !!(H && H.lookApart), apartLooks: H && H.apart ? H.apart.looks : 0, main: !!(H && H.apart && H.apart.main), found: window.__zombie.S.handFound || 0 }; }) : null;
    ok('with a gun for each hand, Zombie Siege uses the lent two-hand finder and its look for hands held apart, and finds the hand', !!z && z.lentTwo && z.apartLooks > 5 && z.main && z.found > 5 && ownFinder === own0, Object.assign({ loads: ownFinder - own0 }, z));
    await p.evaluate(() => { localStorage.removeItem('zombieVRBoth'); window.__app.handOff(); });
    if (f) { await f.evaluate(() => document.getElementById('leave').click()).catch(() => {}); await wait(1500); } }
  await p.evaluate(() => window.__app.stop());
  const rep = (await p.evaluate(() => document.getElementById('txt').value)).split('\n').find((l) => l.startsWith('Games:')) || '';
  ok('the report names the game, how soon it was ready and how long it was played', /Zombie Siege \(ready in [\d.]+ s, played \d+ s(, [^)]*)?\)/.test(rep), rep);
  ok('no error on the page', errs.length === 0, errs.slice(0, 3).join(' | ') || null);
  await b.close(); srv.close();
  process.exit(done('game checks', t0) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
