// The sky tracker (step 6, the Bird tracker), in a background thread of its own. BirdTrack (src/vendor/birdtrack.js,
// copied unchanged from the Bird-Tracking repository at 0.7.0, commit 1712274) finds small things moving against the
// sky in the camera's pictures, allowing for the head's turn when each was taken, learns the lens's width and the
// camera's delay, and follows each thing with a Kalman filter. Its heaviest step runs on the graphics chip (WebGPU),
// as in its own background-thread form (the few lines marked below are taken from its workerMain).
// The page sends: each camera picture (a video frame, one at a time: the next only once this one is done) and the
// head's turn in the picture's own axes; the targets go straight to the drawing thread through a channel of their own.
// A classic worker, so BirdTrack's file is loaded as it is (importScripts).
importScripts('./vendor/birdtrack.js');
const BT = self.BirdTrack;
let bt = null, gpu = null, gpuInfo = 'starting', toDraw = null, width = 640, made = null, looks = 0, found = 0, lastCalSent = 0;
const msList = [];

// (from BirdTrack's workerMain) the graphics chip's form of the heaviest step, and starting it
const mk = (c) => gpu.run(c.cur, c.prev, c.W, c.H, c.R, c.k, c.aspect, c.NB, c.EDGE, c.FAINT).then((r) => r.diff);
async function startGpu() {
  try {
    if (!(self.navigator && self.navigator.gpu)) { gpuInfo = 'processor (no WebGPU here)'; return; }
    const ad = await self.navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!ad) { gpuInfo = 'processor (no graphics adapter)'; return; }
    const dev = await ad.requestDevice(); dev.lost.then(() => { gpu = null; gpuInfo = 'processor (graphics chip lost)'; }); const i = ad.info || {};
    gpu = await BT.GpuWarp(dev); gpuInfo = 'graphics chip' + (i.vendor || i.architecture ? ' (' + [i.vendor, i.architecture].filter(Boolean).join(', ') + ')' : '');
  } catch (err) { gpu = null; gpuInfo = 'processor (' + ((err && err.message) || err) + ')'; }
}

// a picture made small by the browser, turned into one brightness a pixel
let cv = null, cg = null;
function brightness(bm) {
  if (!cv || cv.width !== bm.width || cv.height !== bm.height) { cv = new OffscreenCanvas(bm.width, bm.height); cg = cv.getContext('2d', { willReadFrequently: true }); }
  cg.drawImage(bm, 0, 0); bm.close();
  const px = cg.getImageData(0, 0, cv.width, cv.height).data, lum = new Uint8Array(cv.width * cv.height);
  for (let i = 0, j = 0; i < lum.length; i++, j += 4) lum[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
  return { lum, W: cv.width, H: cv.height };
}

// Getting ready, before Start: the graphics chip started and BirdTrack given two made-up pictures, so the first real
// look needs no new programs (a first use of the graphics chip can hold the whole view up: step 2 found that).
async function warm() {
  await startGpu();
  try {
    const w = BT.create({ width: 160, across: 68, aspect: 9 / 16 }), lum = new Uint8Array(160 * 90).fill(150);
    for (let k = 0; k < 2; k++) { lum[45 * 160 + 80 + k] = 40; w.head(k * 33, { x: 0, y: 0, z: 0, w: 1 }); await w.frame({ lum: lum.slice(), W: 160, H: 90 }, k * 33, null, gpu ? mk : null); }
  } catch (e) {}
  self.postMessage({ ready: true, gpu: gpuInfo, version: BT.version });
}

async function look(frame, t) {
  const fw = frame.displayWidth || frame.codedWidth, fh = frame.displayHeight || frame.codedHeight;
  if (!bt || !made || made.fw !== fw || made.fh !== fh) make(fw, fh);
  const t0 = performance.now(); let pic = null;
  try { const bm = await createImageBitmap(frame, { resizeWidth: width, resizeHeight: Math.max(8, Math.round((width * fh) / fw)), resizeQuality: 'medium' }); frame.close(); pic = brightness(bm); }
  catch (e) { try { frame.close(); } catch (e2) {} }
  if (pic) { await bt.frame(pic, t, null, gpu ? mk : null); looks++; }
  const ms = performance.now() - t0; msList.push(ms); if (msList.length > 30) msList.shift();
  const ts = pic ? bt.targets(t) : [];
  if (ts.length) found++;
  if (toDraw) toDraw.postMessage({ sky: ts.slice(0, 3).map((k) => ({ id: k.id, dir: k.dir, ahead: k.ahead, sure: k.sure, hits: k.hits, speed: k.speed, size: k.size || 0 })), t });
  const cal = bt.calibration, send = cal.learnt && t - lastCalSent > 5000; if (send) lastCalSent = t;
  self.postMessage({ done: true, ms, looks, found, targets: ts.length, gpu: gpuInfo, width, cal: send ? { cal, shape: made.shape } : null, across: cal.across, learnt: cal.learnt });
}

let opts = { across: 68, saved: {} };
function make(fw, fh) {
  const shape = fw >= fh ? 'landscape' : 'portrait', w = Math.min(opts.res || 640, fw);
  bt = BT.create({ width: w, across: Math.round(opts.across || 68), aspect: fh / fw, lead: 1 }); width = w; made = { fw, fh, shape };
  const cal = opts.saved['vrSkyCal-' + shape]; if (cal && cal.learnt) bt.calibration = cal; /* (what was learnt before, kept per shape of picture, as VR Portal keeps it) */
  msList.length = 0;
}

self.onmessage = (e) => { const m = e.data;
  if (m.port) toDraw = m.port;
  if (m.warm) warm();
  if (m.opts) { opts = Object.assign(opts, m.opts); bt = null; made = null; } /* (a new width or a fresh start: made again at the next picture) */
  if (m.stop) { bt = null; made = null; if (toDraw) toDraw.postMessage({ sky: [], t: 0 }); }
  if (m.head && bt) bt.head(m.t, { x: m.head[0], y: m.head[1], z: m.head[2], w: m.head[3] });
  if (m.frame) look(m.frame, m.t);
};
