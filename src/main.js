// The page's own part: it only gathers and passes on. The camera and the motion sensor live here (a page must ask for
// them); everything heavy is in background threads. The page sends the drawing thread: its canvas once, each reading of
// the motion sensor as it comes (with the time, on a clock both share), and each camera picture as a video frame (the
// graphics chip's own copy, handed over, not drawn into a picture first). It keeps nothing else running.
import { makeStreamer } from './webcam-page.js';
import { makeHost } from './games.js';
import { makeLender } from './lend-hands.js';
import { makeVideoPage } from './video-page.js';
import { xr, xrFind, viewOnPage, xrStart, xrStop, xrPage, deviceOf } from './xr.js'; /* (0.29.0: a WebXR headset, Meta Quest) */
const $ = (id) => document.getElementById(id), D = Math.PI / 180;
const NAMES = ['Skeet VR', 'Fruit Slicer', 'Planetary Atlas', 'Sky', 'Blocks', 'Zombie Siege', 'Sailing', 'Video', 'Paint', 'Room measure', 'Objects', '3D viewer', 'HVAC', 'Bird tracker', 'Surroundings', 'Recenter', 'Second screen', 'Webcam', 'Settings', 'Try-out', 'Self-test'];
const abs = () => performance.timeOrigin + performance.now();
const VERSION = '0.29.0';
// (0.29.0) the tiles on a headset: what works there now. The games, Video, the Webcam and the Bird tracker are built on the
// phone's camera and screen, so they are left out until they are made for a headset.
const XR_NAMES = ['3D viewer', 'Blocks', 'Paint', 'Room measure', 'Surroundings', 'Recenter', 'HVAC', 'Settings'];

// the lens settings are VR Portal's own: the same site, so the same saved settings (changing them here changes them there)
const LENS = (() => { let v = {}; try { v = JSON.parse(localStorage.getItem('vrLens') || '{}') || {}; } catch (e) {} return { on: v.on !== false, size: Math.min(125, Math.max(80, +v.size || 100)) }; })();
function lensSave() { LENS.on = $('lensOn').checked; LENS.size = +$('lensSize').value; $('lensSizeO').textContent = LENS.size + '%';
  try { localStorage.setItem('vrLens', JSON.stringify({ on: LENS.on, size: LENS.size })); } catch (e) {} if (worker) worker.postMessage({ lens: { on: LENS.on, size: LENS.size } }); }

// the phone's turn, for a phone held in a viewer with its screen to the eyes and its camera looking out (as three.js's
// device-orientation sum: Euler YXZ of beta, alpha, -gamma, a quarter turn about x, then the screen's own turn)
const fromEuler = (x, y, z) => { const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3]; };
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const screenAngle = () => ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * D;
let yaw0 = null; // (straight ahead is where you face when it starts, and again when the phone goes on its side into the viewer)
let recenters = 0;
// straight ahead set afresh: where you face now (Recenter; back from a game; the phone turned). The drawing thread's head
// prediction forgets the readings before, which were of another straight ahead (a jump read as a fast turn carried the view past)
function recenter() { yaw0 = null; autoAgain = true; if (worker) worker.postMessage({ headReset: true }); }
let autoYaw = 0, autoAgain = false; /* (the checks' stand-in head, ?auto=1, sets straight ahead afresh the same way: from a Recenter on) */
// With rotation lock on, the page stays upright when the phone goes sideways into the viewer (seen on the phone, 5 Dec 2026:
// the two eyes side by side across the upright screen). As in VR Portal's engine: the sensors show which way the phone was
// turned (its right-hand edge points up or down), and the whole view is then drawn a quarter turn round to match.
const TOUCH = 'ontouchstart' in window || navigator.maxTouchPoints > 0; let rot = 0;
function fit() { const pw = innerWidth, ph = innerHeight, land = !TOUCH || pw > ph; if (land) rot = 0;
  const turned = !land && rot !== 0, w = turned ? ph : pw, h = turned ? pw : ph, st = $('view').style;
  st.width = w + 'px'; st.height = h + 'px'; st.transform = 'translate(-50%, -50%) rotate(' + rot + 'deg)';
  const vl = $('vidLayer'); if (vl) { vl.style.width = st.width; vl.style.height = st.height; vl.style.transform = st.transform; } /* (Video's players: the canvas's own size and turn) */ return { w, h, rot }; }
const turnOf = (e) => { let s = screenAngle(); let q = fromEuler((e.beta || 0) * D, (e.alpha || 0) * D, -(e.gamma || 0) * D);
  q = mul(q, [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
  if (TOUCH && innerHeight > innerWidth) { const ry = 2 * (q[0] * q[1] + q[3] * q[2]), nr = ry > 0.6 ? 90 : ry < -0.6 ? -90 : Math.abs(ry) < 0.3 ? 0 : rot;
    if (nr !== rot) { rot = nr; recenter(); if (worker) worker.postMessage({ size: fit() }); } s = rot * D; }
  const qp = rot ? q : null; /* (the picture's own axes: with the page upright and the phone on its side, the picture comes upright to the page) */
  q = mul(q, [0, 0, Math.sin(-s / 2), Math.cos(-s / 2)]);
  if (yaw0 === null) { const f = [2 * (q[0] * q[2] + q[3] * q[1]), 2 * (q[1] * q[2] - q[3] * q[0]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])]; yaw0 = Math.atan2(f[0], f[2]); }
  const y0 = [0, Math.sin(-yaw0 / 2), 0, Math.cos(-yaw0 / 2)]; qPic = qp ? mul(y0, qp) : null; return mul(y0, q); };

let handsOn = true; /* (Settings > Hands, VR Portal's own setting: read once got is made, below) */
let handW = null, handBusy = false, handStats = { seconds: 0, looks: 0, found: 0, ms: [], pinches: 0, delegate: 'not started', rust: false, ready: false, warmMs: 0 };
// The hand finder starts with the page, not with Start. Its first look builds its graphics-chip programs: about three
// seconds in which the whole graphics chip waits, drawing too (measured 5 Dec 2026: gaps of 430 to 560 ms in the view,
// four to five seconds after Start). Done here, on a blank picture, while the start page is still up, that wait is
// over before anything is drawn. Started again after Stop, ready for the next Start.
// The drawing thread also starts with the page, not with Start (seen on the phone, 0.4.0: a 1.2 s pause in the first
// seconds, while the lens's eye pictures, the letters, the windows and their graphics-chip programs were all made at
// once). It makes them all, and draws each once out of sight, while the start page is up; Start then only starts the
// pictures. Made again after Stop, on a new canvas (a canvas is handed to a thread only once).
// VR Portal's saved surroundings: the dial (0 room, 0.5 dimmed, 1 scene), Black, and the scene
const got = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }; handsOn = got('vrHomeHands', true) !== false;
// the games' own choices, as VR Portal's games keep them (skeetVRAim, fruitVRBlade, zombieVRBoth...): handed to the drawing
// thread, which shows them on a game's window; a choice made there comes back as a save
const gameOpts = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^[a-z]+VR[A-Z][A-Za-z0-9]*$/.test(k)) o[k] = got(k, null); } } catch (e) {} return o; };
const saved = () => ({ value: +got('vrHomeSurround', 0) || 0, dark: !!got('vrHomeDark', false), scene: String(got('vrHomeBackdrop', 'sky')) });
let drawReady = false, drawPrimeMs = 0, running = false, gpuBench = null;
function readyNote() { if (xr.on) { $('handNote').textContent = drawReady ? 'Ready.' : 'Getting ready...'; $('go').disabled = !drawReady; return; } $('handNote').textContent = drawReady && handStats.ready && skyStats.ready ? (handStats.delegate.startsWith('not running') ? 'Ready (the hand finder could not start; the rest works without it).' : 'Ready.') : 'Getting ready...'; }
function drawStart() {
  if (!xr.on && !('transferControlToOffscreen' in HTMLCanvasElement.prototype)) return;
  let cv = $('view'); if (cv.dataset.used) { const n = document.createElement('canvas'); n.id = 'view'; cv.replaceWith(n); cv = n; } cv.dataset.used = '1';
  const off = xr.on ? cv : cv.transferControlToOffscreen(); drawReady = false; readyNote();
  worker = xr.on ? viewOnPage() : new Worker(new URL('./draw-worker.js', import.meta.url), { type: 'module' }); /* (a headset's session belongs to the page's own thread: the view runs there) */
  worker.onmessage = (e) => { const m = e.data;
    if (m.error) { $('msg').textContent = m.error; if (running) stop(); }
    if (m.ready) { stats.backend = m.backend; }
    if (m.testTile) window.__testTile = m.testTile; /* (for the checks: a tile's picture as the drawing thread drew it) */
    if (m.save) for (const k in m.save) { try { localStorage.setItem(k, JSON.stringify(m.save[k])); } catch (e) {} }
    if (m.skyCtl) skyCtl(m.skyCtl);
    if (m.camCtl) camCtl(m.camCtl);
    if (m.recenter) { recenters++; recenter(); }
    if (m.camSet) setCamera(m.camSet);
    if (m.handsOn != null) handsOn = !!m.handsOn; /* (Settings > Hands: off, the hand finder is given no pictures) */
    if (m.vid) { const v = m.vid; if (v.open === true) vidPage.open(v); else if (v.open === false) vidPage.close(); if (v.ctl) vidPage.ctl(v.ctl); if (v.load) vidPage.load(v.load); if (v.readList) vidPage.readList(v.readList); if (v.open == null && (v.q != null || v.sharp != null || v.edge != null)) vidPage.set(v); } /* (Video: what the drawing thread asks of the players) */
    if (m.vidPlace) vidPage.place(m.vidPlace);
    if (m.go) { const to = new URL(m.go.url, VRP_BASE()).href; setTimeout(() => { if (running) stop(); location.assign(to); }, 350); } /* (a page that opens on its own: this one is left, as VR Portal's home does) */
    if (m.play && !playing()) host.play(new URL(m.play.url, VRP_BASE()).href, m.play.name);
    if (m.primed) { drawReady = true; drawPrimeMs = m.ms; gpuBench = m.bench; readyNote(); }
    if (m.stats && vidPage.on) { const s = m.stats; vidWatch.best = Math.max(vidWatch.best, s.pictures); vidWatch.slow = vidWatch.best >= 55 && s.pictures < vidWatch.best * 0.6 ? vidWatch.slow + 1 : 0;
      if (vidWatch.slow >= 2 && performance.now() - vidWatch.at > 10000) { vidWatch.slow = 0; vidWatch.at = performance.now(); vidPage.relayer(); } } else if (m.stats) { vidWatch.best = Math.max(vidWatch.best * 0.98, m.stats.pictures); vidWatch.slow = 0; } /* (its best: the view's own rate before the video, too) */ /* (a video playing and the view at well under its best for two seconds: the players' layers set up afresh, at most once in ten seconds) */
    if (m.stats) { const s = m.stats; stats.picks = s.picks; stats.pickName = s.pickName; stats.seconds++; stats.pictures += s.pictures; stats.late += s.late; if ((handStats.ready || xr.on) && stats.seconds > 2) stats.worst = Math.max(stats.worst, s.worst); else stats.startWorst = Math.max(stats.startWorst || 0, s.worst); /* (the first two seconds, while drawing starts, and the hand finder's warm-up if Start came before it was ready, are counted apart) */ stats.drawMs.push(s.drawMs); stats.camFrames += s.camFrames; stats.backend = s.backend; stats.xr = s.xr; stats.lens = s.lens; if (s.surround) stats.surround = s.surround; if (s.picking) stats.picking = s.picking; if (s.viewer) stats.viewer = s.viewer; stats.blocks = s.blocks; stats.paint = s.paint; stats.tryout = s.tryout; stats.selftest = s.selftest; stats.room = s.room; stats.video = s.video; stats.wall = s.wall; stats.tilesAway = s.tilesAway; stats.viewFrame = s.viewFrame; stats.layout = s.layout; stats.setOpts = s.setOpts; stats.vidRelaid = vidPage.stats().relaid; stats.aimed = s.aimed; stats.turnRate = s.turnRate; if (s.skyMarks) stats.skyMarks = s.skyMarks; if (s.tiles) stats.tiles = s.tiles; if (s.windows) { stats.windows = s.windows; stats.hover = s.windows.hover; } if (s.font) stats.font = s.font; stats.rust = s.rust; if (s.turnRate != null) stats.rates.push(s.turnRate);
      $('live').textContent = s.pictures + ' a second' + (s.aimed ? ' · ' + s.aimed : '') + ' · ' + s.backend; } };
  const f0 = fit(); worker.postMessage({ version: VERSION, canvas: off, w: f0.w, h: f0.h, rot: f0.rot, lens: { on: LENS.on, size: LENS.size }, surround: saved(), style: String(got('vrStyle', 'glass')), model: String(got('vrHomeModel', 'headset')), blocks: got('vrBlocks', []), kept: Object.fromEntries(['vrPaintMode', 'vrPaintAim', 'vrTune', 'vrHomeVideo', 'vrHomeYtKey', 'vrHomeTaste', 'vrHomeVideoSize2', 'vrHomeVideoQ', 'vrHomeVideoSharp', 'vrHomeVideoEdge0', 'vrHomeVideoEdge1', 'vrHomeVideoEdge2', 'vrHomeCam1080', 'vrHomeLayout', 'vrHomeHands', 'vrHomeHandModel', 'vrHomeDepth'].map((k) => [k, got(k, null)]).filter((e) => e[1] != null)), /* (Paint's brush and aim, and the Tuning numbers: VR Portal's own, read back here) */ tryout: got('vrwgTryout', null), room: got('vrRoom', null), rest: got('vrHomeRest', true) !== false, webgl: new URLSearchParams(location.search).get('webgl') === '1', dpr: Math.min(devicePixelRatio || 1, 2.5), across: 100, names: xr.on ? XR_NAMES : NAMES, opts: gameOpts() }, [off]);
}

// (step 6) The sky tracker: BirdTrack in a background thread of its own (sky-worker.js), started with the page like the
// hand finder, so its first use of the graphics chip is over before Start. It is given pictures only while it follows
// (chosen in the Bird tracker window, which the drawing thread holds), one at a time, with the head's turn in the
// picture's own axes; what it follows goes straight to the drawing thread. What it learns of the lens is VR Portal's
// own saved setting (vrSkyCal-landscape, vrSkyCal-portrait), and so is the picture width (vrSkyRes).
let skyW = null, skyBusy = false, skyOn = false, qPic = null, skyStats = { ready: false, gpu: 'not started', version: '', looks: 0, found: 0, ms: [], width: 0, across: 0, learnt: false, on: 0 };
// (step 6) The Webcam: VR Portal's own sending code, run here (webcam-page.js), made when the window first asks for it
let camS = null, camStarts = 0;
const camState = () => (camS ? { state: camS.state, code: camS.code, show: camS.show, asking: !!camS.asking, err: camS.err, viewers: camS.viewers, address: camS.address() } : { state: 'off', code: String(got('vrStreamCode', '') || ''), show: got('vrStreamShow', 'camera') === 'view' ? 'view' : 'camera', asking: false, err: '', viewers: 0, address: '' });
const camTell = () => { if (worker) worker.postMessage({ camState: camState() }); };
async function camCtl(req) {
  if (!camS) { camS = await makeStreamer({ camera: () => stream, canvas: () => viewCanvas(), stereo: () => true, turn: () => rot }); camS.onChange = camTell; camS.onAsk = camTell; }
  if (req === 'start') { camStarts++; camS.start(); } else if (req === 'stop') camS.stop(); else if (req === 'show') camS.setShow(camS.show === 'view' ? 'camera' : 'view'); else if (req === 'new') camS.newCode(); else if (req === 'allow') camS.allow(); else if (req === 'refuse') camS.refuse();
  camTell();
}
function skyStart() {
  skyW = new Worker(new URL('./sky-worker.js', import.meta.url)); skyBusy = false;
  skyW.onmessage = (e) => { const m = e.data;
    if (m.ready) { skyStats.ready = true; skyStats.gpu = m.gpu; skyStats.version = m.version; readyNote(); }
    if (m.done) { skyBusy = false; skyStats.looks = m.looks; skyStats.found = m.found; skyStats.ms.push(m.ms); if (skyStats.ms.length > 300) skyStats.ms.shift(); skyStats.gpu = m.gpu; skyStats.width = m.width; skyStats.across = m.across; skyStats.learnt = m.learnt;
      if (m.cal) try { localStorage.setItem('vrSkyCal-' + m.cal.shape, JSON.stringify(m.cal.cal)); } catch (e) {}
      if (worker) worker.postMessage({ skyStatus: { width: m.width, looks: m.looks } }); } };
  skyW.postMessage({ warm: true });
}
function skyCtl(c) {
  skyOn = !!c.on; try { localStorage.setItem('vrSkyRes', JSON.stringify(c.res || 0)); } catch (e) {}
  if (!skyW) return;
  if (skyOn) { skyStats.on++; skyW.postMessage({ opts: { res: c.res || 0, across: camAcross, saved: { 'vrSkyCal-landscape': got('vrSkyCal-landscape', null), 'vrSkyCal-portrait': got('vrSkyCal-portrait', null) } } }); }
  else { skyW.postMessage({ stop: true }); skyBusy = false; }
}
// (for the checks, ?skytest=1) made-up pictures of a plain sky with one small dark thing crossing it, 10 degrees a
// second, in place of the camera's, for the sky tracker only
let skyTestT0 = 0, skyTestCv = null;
function skyTestFrame() {
  if (!skyTestCv) { skyTestCv = new OffscreenCanvas(1280, 720); skyTestT0 = performance.now(); }
  const g = skyTestCv.getContext('2d'), sg = g.createLinearGradient(0, 0, 0, 720); sg.addColorStop(0, '#6f9fd6'); sg.addColorStop(1, '#bcd4ee'); g.fillStyle = sg; g.fillRect(0, 0, 1280, 720);
  const t = (performance.now() - skyTestT0) / 1000, k = 2 * Math.tan((68 * D) / 2), ang = (-12 + 10 * (t % 4)) * D; /* (from 12 degrees left to 28 right, again every 4 s) */
  const x = 640 + (Math.tan(ang) / k) * 1280, y = 260; g.fillStyle = '#20242c'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
  skyTestCv.truth = { yawDeg: -ang / D, t: abs() }; /* (left of the middle is positive yaw: the direction it is in) */
  (skyTestCv.past = skyTestCv.past || []).push(skyTestCv.truth); if (skyTestCv.past.length > 600) skyTestCv.past.shift();
  return new VideoFrame(skyTestCv, { timestamp: Math.round(t * 1e6) });
}
function handStart() { handStats.ready = false; handBusy = false; readyNote();
  handW = new Worker(new URL('./hand-worker.js', import.meta.url));
  handW.onmessage = (e) => { const m = e.data; if (m.raw) lender.got(m.raw); if (m.done) handBusy = false; if (m.ready) { handStats.delegate = m.delegate; handStats.warmMs = m.warmMs || 0; handStats.ready = true; readyNote(); } if (m.error) { handStats.delegate = 'not running (' + m.error + ')'; handStats.ready = true; readyNote(); }
    if (m.stats) { const s = m.stats; handStats.seconds++; handStats.looks += s.looks; handStats.found += s.found; if (s.looks) handStats.ms.push(s.ms); handStats.pinches += s.pinches; handStats.rust = s.rust; } };
  handW.postMessage({ start: { fake: new URLSearchParams(location.search).get('fakehand') === '1' } }); }
let worker = null, video = null, stream = null, sensor = false, sent = 0, started = 0;
const stats = { picks: 0, pickName: '', seconds: 0, pictures: 0, late: 0, worst: 0, drawMs: [], camFrames: 0, backend: '', rust: false, rates: [] };
const page = { gaps: [], last: 0 }; // (the page's own pictures, to show it is free)


// (step 7) The camera, opened by VR Portal's own code (src/vrportal/v1-camera.js, word for word): the lens VR Portal was
// told to use (vrCamLens: Auto tries the ultra-wide first, unless it has failed twice on this phone), and 1080p if chosen
// there (vrHomeCam1080). The room is drawn at the width of the lens that opened: 100 degrees for the ultra-wide, 68 for
// the ordinary one (until 0.9 the rebuild assumed 100 without asking for that lens).
const camInfo = {}; let camAcross = 100, camApi = null, camGot = '', camFront = false, camSwitches = 0;
// Settings' Camera and Camera picture (as VR Portal's): the back or the front camera, the picture at 720p or 1080p. The front
// camera is opened plainly (it has one lens; its picture comes mirrored, as in VR Portal), the back through VR Portal's own
// camera code; a new picture size is asked of the camera already open, as VR Portal's home asks it. The drawing thread is told.
async function setCamera(req) {
  if (!running || !stream) return;
  if (req.hd != null) { try { localStorage.setItem('vrHomeCam1080', JSON.stringify(!!req.hd)); } catch (e) {} const tr = stream.getVideoTracks()[0], s = tr.getSettings ? tr.getSettings() : {}, tall = s.height > s.width, L = req.hd ? 1920 : 1280, S = req.hd ? 1080 : 720;
    try { await tr.applyConstraints({ width: { ideal: tall ? S : L }, height: { ideal: tall ? L : S } }); } catch (e) {} const g = tr.getSettings(); camGot = (g.width || '?') + 'x' + (g.height || '?'); camSwitches++; }
  if (req.front != null && !!req.front !== camFront) {
    stream.getTracks().forEach((t) => t.stop()); let st = null, front = false;
    if (req.front) { try { const hd = got('vrHomeCam1080', false); st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'user' }, width: { ideal: hd ? 1920 : 1280 }, height: { ideal: hd ? 1080 : 720 } } }); video.srcObject = st; const pl = video.play(); if (pl && pl.catch) pl.catch(() => {}); front = true; camAcross = 68; } catch (e) { st = null; } }
    if (!st) { st = await openCamera(video); front = false; }
    stream = st; camFront = front; camSwitches++; const g = st.getVideoTracks()[0].getSettings(); camGot = (g.width || '?') + 'x' + (g.height || '?');
    if (worker) worker.postMessage({ across: camAcross }); }
  if (worker) worker.postMessage({ camState: { front: camFront, hd: !!got('vrHomeCam1080', false), got: camGot } });
}
async function openCamera(vid) {
  if (!camApi) { const VRE = {}, store = { get: got, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
    new Function('VRE', 'store', await (await fetch(new URL('./vrportal/v1-camera.js', import.meta.url))).text())(VRE, store);
    camApi = VRE.camera({ vid, plainKey: 'vrHomePlainCam', info: camInfo, lens: () => (['auto', 'wide', 'regular'].includes(got('vrCamLens', 'auto')) ? got('vrCamLens', 'auto') : 'auto') }); }
  const st = await camApi.startCamera();
  const wide = camInfo.camWide === 'in use' || /ultra/i.test(camInfo.cam || '');
  camAcross = wide ? 100 : 68;
  if (got('vrHomeCam1080', false)) { const tr = st.getVideoTracks()[0], s = tr.getSettings ? tr.getSettings() : {}, tall = s.height > s.width; /* (as VR Portal's home asks for it: the same way round as the picture) */
    try { await tr.applyConstraints({ width: { ideal: tall ? 1080 : 1920 }, height: { ideal: tall ? 1920 : 1080 } }); } catch (e) {} }
  const g = st.getVideoTracks()[0].getSettings(); camGot = (g.width || '?') + 'x' + (g.height || '?');
  return st;
}

// (step 9) The games, through the adapter (src/games.js): a game's own page in a frame, lent the camera, the sound and
// the motion sensor, as VR Portal's home lends them. While it plays, the rebuild draws nothing and looks for nothing.
let audioCtx = null, headPitch = 0; const gamesPlayed = [];
const VRP_BASE = () => new URL('../VR-Portal/', location.href); /* (VR Portal's apps.json gives each game's address from VR Portal's own place) */
const vidWatch = { best: 0, slow: 0, at: 0 };
const vidPage = makeVideoPage({ layer: $('vidLayer'), onState: (st) => { if (worker) worker.postMessage({ vidState: st }); }, onEvent: (e) => { if (worker) worker.postMessage({ vidEvent: e }); } }); /* (Video's players, over the view) */
const lender = makeLender({ video: () => video, send: (f) => { if (!handW || handBusy) return false; handBusy = true; handW.postMessage({ frame: f }, [f]); return true; }, post: (m) => { if (handW) handW.postMessage(m); } });
const host = makeHost({ video: () => video, stream: () => stream, info: () => camInfo, audio: () => audioCtx, pitch: () => headPitch, lend: () => (handW && handStats.ready && !/^not running/.test(handStats.delegate) ? lender : null),
  onShown(g) { if (worker) worker.postMessage({ pause: true }); },
  onBack(g) { gamesPlayed.push({ name: g.name, readyMs: g.readyMs, secs: g.secs, hands: g.lent ? g.handAnswers + ' of ' + g.handLooks : '' }); recenter(); if (worker) worker.postMessage({ pause: false }); } });
const playing = () => !!host.playing;
const viewCanvas = () => { const g = host.playing; return (g && g.shown && g.canvas && g.canvas()) || $('view'); }; /* (the Webcam's "what you see": the game's own picture while one plays) */
// (0.29.0) on a headset: the session is asked for in the press itself, then the view draws in it. Leaving it (the Quest's own
// button) comes back here with the report. No camera, motion sensor or hand finder: the headset has its own.
function statsNew() { for (const k of Object.keys(stats)) delete stats[k]; Object.assign(stats, { picks: 0, pickName: '', seconds: 0, pictures: 0, late: 0, worst: 0, drawMs: [], camFrames: 0, backend: '', rust: false, rates: [] }); }
async function startXR() {
  try { await xrStart(() => { if (running) stop(); }); } catch (e) { $('msg').textContent = 'The headset did not open the view: ' + ((e && e.message) || e); return; }
  statsNew(); stats.drawReadyAtStart = drawReady; running = true; worker.postMessage({ xrGo: true }); $('panel').hidden = true; $('bar').hidden = false;
}
async function start(auto) {
  $('msg').textContent = ''; if (xr.on) return startXR();
  if (!('transferControlToOffscreen' in HTMLCanvasElement.prototype)) { $('msg').textContent = 'This browser cannot draw in a background thread (no OffscreenCanvas). Use Safari on iOS 17 or later, or a current Chrome.'; return; }
  try {
    if (!auto && window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') throw new Error('The motion sensor was not allowed.'); }
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) {} /* (made from this touch, so a game is lent sound that is allowed) */
    video = document.createElement('video'); video.playsInline = true; video.muted = true;
    stream = await openCamera(video); /* (VR Portal's own camera code: it sets the video playing) */
  } catch (e) { $('msg').textContent = (e && e.name === 'NotAllowedError' ? 'The camera was not allowed. ' : '') + ((e && e.message) || e); return; }
  // each Start makes a report of its own
  statsNew();
  Object.assign(handStats, { seconds: 0, looks: 0, found: 0, ms: [], pinches: 0 }); page.gaps = []; page.last = 0;
  if (!worker) drawStart(); stats.drawReadyAtStart = drawReady; running = true; worker.postMessage({ go: true, size: fit(), across: camAcross });
  // (step 2) the hand thread, and a channel of their own between it and the drawing thread
  if (!handW) handStart(); handStats.readyAtStart = handStats.ready; const ch = new MessageChannel(); /* (the hand thread, and a channel of their own between it and the drawing thread) */
  handW.postMessage({ port: ch.port1 }, [ch.port1]); worker.postMessage({ handPort: ch.port2 }, [ch.port2]);
  if (!skyW) skyStart(); const ch2 = new MessageChannel(); skyW.postMessage({ port: ch2.port1 }, [ch2.port1]); worker.postMessage({ skyPort: ch2.port2, skyRes: +got('vrSkyRes', 0) || 0 }, [ch2.port2]); /* (the sky tracker's own channel to the drawing thread) */
  camTell(); /* (the Webcam's window knows the code before anything is fetched) */
  addEventListener('resize', () => worker && worker.postMessage({ size: fit() }));
  autoAgain = false; autoYaw = 0;
  const sendAuto = (q) => { if (autoAgain) { autoAgain = false; autoYaw = Math.atan2(2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])); } send(mul([0, Math.sin(-autoYaw / 2), 0, Math.cos(-autoYaw / 2)], q)); };
  if (auto) { const t0 = abs(); setInterval(() => { const t = (abs() - t0) / 1000; if (fixedLook) { const [y, p] = fixedLook; sendAuto(mul([0, Math.sin(y * D / 2), 0, Math.cos(y * D / 2)], [Math.sin(p * D / 2), 0, 0, Math.cos(p * D / 2)])); return; } sendAuto(mul([0, Math.sin(14 * D * Math.sin(t * 0.7) / 2), 0, Math.cos(14 * D * Math.sin(t * 0.7) / 2)], [Math.sin(4 * D * Math.sin(t * 0.5) / 2), 0, 0, Math.cos(4 * D * Math.sin(t * 0.5) / 2)])); }, 16); }
  else addEventListener('deviceorientation', (e) => { if (e.alpha == null) return; sensor = true; send(turnOf(e)); });
  // each camera picture, as it comes, handed to the drawing thread as a video frame (or a picture, where there are none)
  const canFrame = typeof VideoFrame !== 'undefined';
  const onFrame = () => { if (!running || !worker) return; if (playing()) { if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame); else setTimeout(onFrame, 33); return; } /* (a game is playing: it reads the picture itself) */
    try { if (canFrame) { const f = new VideoFrame(video); if (handW && !handBusy && handsOn) { const g = f.clone(); handBusy = true; handW.postMessage({ frame: g }, [g]); }
      if (skyOn && skyW && !skyBusy) { const g2 = SKYTEST ? skyTestFrame() : f.clone(); skyBusy = true; skyW.postMessage({ frame: g2, t: abs() }, [g2]); } worker.postMessage({ frame: f }, [f]); sent++; } else createImageBitmap(video).then((b) => { worker.postMessage({ frame: b }, [b]); sent++; }); } catch (e) {}
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame); else setTimeout(onFrame, 33); };
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(onFrame); else onFrame();
  started = performance.now(); $('panel').hidden = true; $('bar').hidden = false;
  if (!tapWired) { tapWired = true; addEventListener('pointerdown', (e) => { if (running && worker && !(e.target && e.target.closest && e.target.closest('#bar'))) worker.postMessage({ tap: true }); }); } /* (the viewer's button taps the screen: a pick, as in VR Portal) */
  const pageTick = (t) => { if (!running) return; if (page.last) page.gaps.push(t - page.last); page.last = t; requestAnimationFrame(pageTick); }; requestAnimationFrame(pageTick);
}
const SKYTEST = new URLSearchParams(location.search).get('skytest') === '1';
function send(q) { if (!running || !worker) return; const t = abs(); headPitch = (Math.asin(Math.max(-1, Math.min(1, 2 * (q[3] * q[0] - q[1] * q[2])))) * 180) / Math.PI; /* (how far up or down the head looks: for the way home from a game) */ worker.postMessage({ head: q, t }); if (skyOn && skyW) skyW.postMessage({ head: qPic || q, t }); }
let fixedLook = null; // (for the checks: hold the head still at [yaw, pitch] degrees, left and up positive)
let tapWired = false;
let camSize = '-'; // (read while the camera is on: after Stop it is 0 by 0)
function stop() { if (xr.on) { running = false; xrStop(); $('bar').hidden = true; $('panel').hidden = false; $('out').hidden = false; $('txt').value = report(); return; } /* (its view is kept, ready for the next Enter VR) */ if (video && video.videoWidth) camSize = video.videoWidth + 'x' + video.videoHeight; if (handW) { const h = handW; handW = null; handStats.ready = false; setTimeout(() => { h.terminate(); if (!handW) handStart(); }, 200); } /* (a moment first, so a picture it was given is looked at and let go) */ if (playing()) host.back(); running = false; if (camS) camS.stop(); if (skyOn) skyCtl({ on: false, res: +got('vrSkyRes', 0) || 0 }); if (worker) { const w = worker; worker = null; drawReady = false; readyNote(); w.postMessage({ stop: true }); setTimeout(() => { w.terminate(); if (!worker) drawStart(); }, 200); } /* (not Ready until the new one is made; and made only if a Start has not made one already: a Start pressed in this moment had made one, then this a second that replaced it, 6 Dec 2026, GitHub's checks) */ /* (told to stop and let go of the camera picture it holds, then ended: a thread ended holding one left it to the browser to throw away, which the browser counts as an error) */ if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; $('bar').hidden = true; $('panel').hidden = false; $('out').hidden = false; $('txt').value = report(); }
function report() {
  const secs = Math.max(1, stats.seconds), d = stats.drawMs.slice().sort((a, b) => a - b), pg = page.gaps.slice().sort((a, b) => a - b), r = stats.rates.slice().sort((a, b) => a - b);
  return ['VR Portal (WebGPU) report, version ' + VERSION + ', ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
    'Device: ' + deviceOf(navigator.userAgent, navigator.maxTouchPoints),
    ...(stats.xr ? ['Headset (WebXR): each eye ' + stats.xr.w + 'x' + stats.xr.h + ' pixels; ' + (xr.room ? 'the room seen through its cameras' : 'no view of the room') + '; controls: ' + (stats.xr.scheme === 'hands' ? 'hands' : 'Touch controllers') + ', ' + stats.xr.turns + ' turns by stick, ' + stats.xr.backs + ' times back, pointing changed hands ' + stats.xr.swaps + ' times; the head lost for ' + stats.xr.lost + ' pictures'] : []),
    'Browser: ' + (() => { const u = navigator.userAgent, v = /Version\/([\d.]+)/.exec(u); return (/iPhone|iPad/.test(u) ? 'iPhone or iPad' : /Android/.test(u) ? 'Android' : 'desktop') + (v ? ', Safari ' + v[1] : /Chrome\/([\d.]+)/.test(u) ? ', Chrome ' + u.match(/Chrome\/([\d.]+)/)[1] : ''); })(),
    'Drawn with: ' + stats.backend + (xr.on ? ', on the page' + String.fromCharCode(8217) + 's own thread (a headset asks for that), made ' : ', in a background thread, made ') + (stats.drawReadyAtStart ? 'before Start' : 'after Start') + (drawPrimeMs ? ' (in ' + Math.round(drawPrimeMs) + ' ms)' : '') + '; head prediction ' + (stats.rust ? 'by the Rust part' : 'not loaded (the sensor as it is)'),
    'Screen ' + innerWidth + 'x' + innerHeight + ' points, ' + Math.min(devicePixelRatio || 1, 2.5) + ' pixels a point, both eyes; ' + secs + ' s',
    'Lens: ' + (stats.lens && stats.lens.fov ? 'fitted to the 2015 Cardboard, picture size ' + stats.lens.size + '%; each eye drawn ' + stats.lens.ew + 'x' + stats.lens.eh + ' pixels, seeing ' + Math.round(stats.lens.fov.outer + stats.lens.fov.inner) + ' degrees across and ' + Math.round(stats.lens.fov.up + stats.lens.fov.down) + ' up and down' : 'not fitted (switched off)'),
    'Windows: ' + (stats.windows ? stats.windows.opened + ' opened, ' + stats.windows.closed + ' closed by Close' + (stats.windows.open ? ', ' + stats.windows.open + ' open at Stop' : '') + (stats.windows.size ? '; words ' + stats.windows.size.bodyDeg + ' degrees tall (titles ' + stats.windows.size.titleDeg + '), Close ' + stats.windows.size.closeAcrossDeg + ' degrees across' : '') : 'none opened') + '; letters: ' + (stats.font ? (stats.font.error ? 'could not be made (' + stats.font.error + ')' : stats.font.face + ', ' + (stats.font.sdf ? 'sharp at any size (a distance field made by the Rust part in ' + stats.font.sdfMs + ' ms)' : 'from a plain picture (the Rust part was not in)') + ', ready in ' + stats.font.ms + ' ms') : 'not made'),
    'Tiles: ' + (stats.tiles ? (stats.tiles.error ? 'VR Portal' + String.fromCharCode(8217) + 's drawing code could not be loaded (' + stats.tiles.error + ')' : 'style ' + stats.tiles.style + ', drawn by VR Portal' + String.fromCharCode(8217) + 's own code, ' + stats.tiles.drawn + ' pictures in ' + stats.tiles.ms + ' ms all told, letters ' + stats.tiles.face + (stats.tiles.water && stats.tiles.water.on ? '; the water moving in its vials' + (stats.tiles.water.bursts ? ', ' + stats.tiles.water.bursts + (stats.tiles.water.bursts === 1 ? ' burst' : ' bursts') + ' on opening' : '') : '')) : '-'),
    'Surroundings: ' + (stats.surround ? (stats.surround.dark ? 'Black' : stats.surround.value === 0 ? 'my room' : stats.surround.value === 0.5 ? 'my room, dimmed' : stats.surround.value === 1 ? stats.surround.scene : 'blend ' + Math.round(stats.surround.value * 100) + '%, ' + stats.surround.scene) + (['sky', 'tide', 'heather', 'ember', 'hangar', 'notebook'].includes(stats.surround.wanted) ? '' : ' (the scene ' + stats.surround.wanted + ' from VR Portal is not here yet)') + (stats.surround.ticks ? '; Waves drawn ' + stats.surround.ticks + ' times' : '') + (stats.surround.inkErr ? '; the Notebook could not be made (' + stats.surround.inkErr + ')' : stats.surround.inkMs != null ? '; the Notebook made in ' + stats.surround.inkMs + ' ms before Start' : '') : '-'),
    'Settings: ' + (stats.setOpts || 'hands ' + (handsOn ? 'on' : 'off')),
    'Recenter: ' + (recenters ? recenters + ' times' : 'not used'),
    (stats.tryout || 'Try-out: not opened'),
    ...(stats.selftest || ['Self-test: not run']),
    'Video: ' + (stats.video && (stats.video.opened || (stats.wall && stats.wall.opened)) ? 'the wall opened ' + ((stats.wall && stats.wall.opened) || 0) + ' times, the screen ' + stats.video.opened + '; moved on by itself ' + stats.video.advanced + ' times; picture ' + stats.video.q + (stats.video.sharp ? ', sharpened' : '') + ', edge ' + stats.video.edge + '; ' + (stats.video.key ? 'YouTube key in use, ' + stats.video.lined + ' lined up' : 'no YouTube key') + (stats.wall ? '; thumbnails ' + stats.wall.thumbs + (stats.wall.thumbsBad ? ' (' + stats.wall.thumbsBad + ' could not be had)' : '') : '') + (stats.vidRelaid ? '; players set up afresh ' + stats.vidRelaid + ' times' : '') + (stats.video.title ? '; last: ' + stats.video.title : '') + (stats.video.err ? '; ' + stats.video.err : '') : 'not used'),
    ...(vidPage.stats().snapshot ? ['Video placement: ' + JSON.stringify(vidPage.stats().snapshot)] : []), /* (where the players were asked to go, and where they were drawn: for the phone) */
    'Room measure: ' + (stats.room && stats.room.marks ? stats.room.marks + ' marks made; ' + stats.room.corners + ' corners kept, eye height ' + stats.room.h + ' m' + (stats.room.area ? ', floor ' + stats.room.area + ' square m' : '') : 'not used'),
    'Paint: ' + (stats.paint && stats.paint.opened ? 'opened ' + stats.paint.opened + ' times; ' + stats.paint.drawn + ' strokes drawn, ' + stats.paint.strokes + ' on the sheet; brush: ' + stats.paint.mode : 'not used'),
    'Blocks: ' + (stats.blocks && stats.blocks.opened ? 'opened ' + stats.blocks.opened + ' times; ' + stats.blocks.placed + ' placed, ' + stats.blocks.removed + ' removed, ' + stats.blocks.undone + ' undone; ' + stats.blocks.count + ' on the table' : 'not used'),
    '3D viewer: ' + (stats.viewer && stats.viewer.opened ? 'opened ' + stats.viewer.opened + ' times; turned by hand ' + stats.viewer.turned + ' times' + (stats.viewer.on ? '; showing ' + stats.viewer.model : '') : 'not used'),
    'Games: ' + (gamesPlayed.length ? gamesPlayed.map((g) => g.name + ' (ready in ' + (g.readyMs >= 0 ? (g.readyMs / 1000).toFixed(1) + ' s' : 'no word: shown after 15 s') + ', played ' + g.secs + ' s' + (g.hands ? ', hand finder lent: ' + g.hands + ' looks answered' : ', its own hand finder') + ')').join('; ') + ', run in a frame here, lent the camera, sound and motion' : 'none played'),
    'Webcam: ' + (camS ? 'started ' + camStarts + ' times, now ' + camS.state + (camS.err ? ' (' + camS.err + ')' : '') + '; a PC asked ' + camS.asks + ' times, allowed ' + camS.allows + ', refused ' + camS.refuses + '; joined ' + camS.viewers + ' times; showing ' + (camS.show === 'view' ? 'what you see' : 'the camera') : 'not used'),
    'Sky tracker: ' + (skyStats.on ? 'BirdTrack ' + skyStats.version + ' in a background thread, its heaviest step on the ' + skyStats.gpu + '; ' + skyStats.looks + ' looks of ' + (skyStats.ms.length ? Math.round(skyStats.ms.slice().sort((a, b) => a - b)[skyStats.ms.length >> 1]) : '-') + ' ms at ' + skyStats.width + ' across, something followed in ' + Math.round((100 * skyStats.found) / Math.max(1, skyStats.looks)) + '% of them; the lens ' + (skyStats.learnt ? 'learnt as ' + Math.round(skyStats.across) + ' degrees across' : 'not learnt yet (' + Math.round(skyStats.across || 68) + ' degrees assumed)') : 'not used (ready: ' + (skyStats.ready ? skyStats.gpu : 'no') + ')'),
    'Graphics chip, measured before Start: ' + (gpuBench ? 'a picture takes ' + gpuBench.on + ' ms with the lens fitting (eyes ' + gpuBench.eyePx + ', screen ' + gpuBench.screenPx + '), ' + gpuBench.off + ' ms without' : 'not measured (the graphics chip cannot say when it is done here)'),
    'Pictures (drawing thread): ' + (stats.pictures / secs).toFixed(1) + ' a second; ' + Math.round((100 * stats.late) / Math.max(1, stats.pictures)) + '% late (over 25 ms); worst gap ' + Math.round(stats.worst) + ' ms (' + Math.round(stats.startWorst || 0) + ' ms while starting' + (handStats.readyAtStart ? '' : ', with the hand finder still warming up') + '); drawing ' + (d.length ? d[d.length >> 1].toFixed(2) : '-') + ' ms a picture',
    'The page itself: ' + (pg.length ? (1000 * pg.length / pg.reduce((a, b) => a + b, 0)).toFixed(1) + ' a second, worst gap ' + Math.round(pg[pg.length - 1]) + ' ms' : '-'),
    'Camera: ' + (camFront ? 'front; ' : '') + (camSwitches ? 'switched ' + camSwitches + ' times in Settings; ' : '') + (video && video.videoWidth ? video.videoWidth + 'x' + video.videoHeight : camSize) + (got('vrHomeCam1080', false) ? ' (1080p asked, given ' + camGot + ')' : '') + '; lens asked ' + (camInfo.camLens || '?') + ', widest ' + (camInfo.camWide || '?') + ' (' + (camInfo.cam || 'no name') + '), drawn at ' + camAcross + ' degrees across; ' + Math.round(stats.camFrames / secs) + ' pictures a second reached the drawing thread, as ' + (typeof VideoFrame !== 'undefined' ? 'video frames' : 'pictures'),
    'Picking: ' + (stats.picking ? stats.picking.by.pinch + ' by pinching, ' + stats.picking.by.rest + ' by resting the ring (rest to pick ' + (stats.picking.rest ? 'on' : 'off') + ', VR Portal' + String.fromCharCode(8217) + 's own setting), ' + stats.picking.by.tap + ' by the viewer' + String.fromCharCode(8217) + 's button' + (stats.picking.by.trigger ? ', ' + stats.picking.by.trigger + ' by pointing on a headset' : '') : '-'),
    'Hand: found by ' + handStats.delegate + ', in a background thread' + (handStats.warmMs ? ', its first look ' + Math.round(handStats.warmMs) + ' ms, made ' + (handStats.readyAtStart ? 'before Start' : 'after Start') : '') + (handStats.rust ? ', steadied and its pinch read by the Rust part' : '') + '; ' + (handStats.seconds ? (handStats.looks / handStats.seconds).toFixed(1) + ' looks a second, a hand in ' + Math.round((100 * handStats.found) / Math.max(1, handStats.looks)) + '% of them, a look ' + (handStats.ms.length ? handStats.ms.slice().sort((a, b) => a - b)[handStats.ms.length >> 1].toFixed(1) : '-') + ' ms; ' + handStats.pinches + ' pinches; ' + (stats.picks || 0) + ' tiles picked' + (stats.pickName ? ' (last: ' + stats.pickName + ')' : '') : 'no looks'),
    'Head: ' + (sensor ? 'motion sensor' : 'turned by the page (no sensor)') + (r.length ? '; turning ' + r[r.length >> 1] + ' degrees a second typical, ' + r[r.length - 1] + ' at most' : '')].join('\n');
}
// A version this browser has not run before: every part is fetched anew once, then the page loads again, so no part
// can be left over from an older version (the button alone could only mend what it already knew of).
const firstOfVersion = (() => { if (navigator.webdriver) return false; try { if (localStorage.getItem('vrWebgpuVersion') === VERSION) return false; localStorage.setItem('vrWebgpuVersion', VERSION); return true; } catch (e) { return false; } })();
setTimeout(() => { if (firstOfVersion) { fresh(); return; } const phone = () => { handStart(); drawStart(); skyStart(); }, look = xrFind(new URLSearchParams(location.search).get('xr')); if (look) look.then((on) => { if (on) { xrPage(xr.device); drawStart(); } else phone(); }); else phone(); }, 0); /* (once the whole page's script has run: fresh() needs PARTS, made further down) */
$('go').onclick = () => start(new URLSearchParams(location.search).get('auto') === '1');
$('stop').onclick = stop;
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('txt').value); $('copy').textContent = 'Copied'; } catch (e) { $('txt').select(); } };
// Getting the newest version, as VR Portal's home does. A phone keeps its own copy of the page and its parts, and a page
// saved to the home screen has no reload button, so an update can sit unseen. newest() asks the site which version it
// has now, going round the phone's copy; fresh() fetches the page and every part anew, which replaces the phone's
// copies, and then loads the page again.
// Every file the page is made of. (Until 0.5.2 the letters, windows and surroundings were missing here, so a phone kept
// its old copy of them: the Sky stayed black on the phone after it was mended, 5 Dec 2026. A check now fails if a
// file in src/ is not listed.)
const PARTS = ['./', 'index.html', 'src/main.js', 'src/xr.js', 'src/xr-view.js', 'src/draw-worker.js', 'src/hand-worker.js', 'src/text.js', 'src/windows.js', 'src/surroundings.js', 'src/inkworld.js', 'src/tiles.js', 'src/tile-wall.js', 'src/water.js', 'src/sky-worker.js', 'src/skymarks.js', 'src/webcam.js', 'src/webcam-page.js', 'src/vrportal/44-stream.js', 'src/viewer.js', 'src/blocks.js', 'src/tryout.js', 'src/selftest.js', 'src/room.js', 'src/video.js', 'src/video-page.js', 'src/video-wall.js', 'src/vrportal/12-video-rec.js', 'src/paint.js', 'src/vrportal/11-paint.js', 'src/vrportal/v1-hands.js', 'src/vrportal/02-pinch.js', 'src/vrportal/22-tuning.js', 'src/vrportal/41-selftest.js', 'src/vrportal/32-tryout.js', 'tryout.json', 'src/vrportal/20-blocks.js', 'src/games.js', 'src/lend-hands.js', 'src/vrportal/18-viewer.js', 'src/vrportal/v1-camera.js', 'src/vendor/birdtrack.js', 'src/vrportal-parts.js', 'src/vrportal/01-sizes.js', 'src/vrportal/06-home-card.js', 'src/vrportal/13-styles.js', 'src/vrportal/14-icons.js', 'src/vrportal/15-type.js', 'src/vrportal/26-badge.js', 'src/vrportal/27-tile.js', 'src/vrportal/28-water.js', 'src/vrportal/29-notebook.js', 'src/vrportal/30-inkworld.js', 'wasm/portal_core.wasm'];
async function newest() { try { const m = /const VERSION = '([0-9.]+)'/.exec(await (await fetch('src/main.js?now=' + Date.now(), { cache: 'no-store' })).text()), v = m ? m[1] : '', num = (x) => x.split('.').reduce((s, p) => s * 1000 + (+p || 0), 0); return { v, newer: !!v && num(v) > num(VERSION) }; } catch (e) { return { failed: true }; } }
async function fresh() { $('freshNote').textContent = 'Getting the newest version...'; await Promise.all(PARTS.map((u) => fetch(u, { cache: 'reload' }).catch(() => {}))); location.reload(); }
$('fresh').onclick = fresh; $('ver').textContent = 'Version ' + VERSION;
newest().then((n) => { if (n.failed) return; $('freshNote').textContent = n.newer ? 'A newer version is ready (' + n.v + '). Press the button to get it.' : 'You have the newest (version ' + VERSION + ').'; if (n.newer) $('fresh').className = ''; });
$('lensOn').checked = LENS.on; $('lensSize').value = LENS.size; $('lensSizeO').textContent = LENS.size + '%'; $('lensOn').onchange = lensSave; $('lensSize').oninput = lensSave;
window.__app = { camNow: () => ({ front: camFront, got: camGot, switches: camSwitches, across: camAcross }), host: () => host.playing, game: () => gamesPlayed, handOff: () => handW && handW.postMessage({ fakeOff: true }), handOn: () => handW && handW.postMessage({ fakeOn: true }), viewFrom: () => { const c = viewCanvas(); return c === $('view') ? 'home' : c && c.ownerDocument !== document ? 'game' : 'none'; }, lent: () => ({ looks: lender.looks, answers: lender.answers, found: lender.found, sent: lender.sent }), start, stop, report, stats, LENS, newest, handStats, skyStats, cam: () => camS && { state: camS.state, code: camS.code, asking: !!camS.asking, viewers: camS.viewers }, skyTruth: (t) => { const P = (skyTestCv && skyTestCv.past) || []; let best = null; for (const x of P) if (!best || Math.abs(x.t - t) < Math.abs(best.t - t)) best = x; return best; }, ready: () => drawReady && (xr.on || handStats.ready && skyStats.ready), look: (y, p) => { fixedLook = y == null ? null : [y, p || 0]; }, test: (t) => worker && worker.postMessage({ test: t }) };
