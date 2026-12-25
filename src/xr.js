// VR Portal in a standalone headset (Meta Quest), the page's side (the owner, 24 Dec 2026: "make the Vr-portal work in the
// meta quest too"). In a Quest's own browser the Start button opens a WebXR session: the headset gives the head's place
// and turn and each eye's own picture shape, so the Cardboard lenses, the motion sensor, the phone's camera and the hand
// finder are not used. Everywhere else nothing changes.
// - WebXR sessions belong to the page's own thread, so there the view (src/draw-worker.js) runs on the page, not in a
//   worker: viewOnPage() gives it the same two-way messages a worker has.
// - it is drawn with WebGL 2: three.js r178 cannot draw a headset session with WebGPU
// - the headset's own cameras show the room round you where it offers that ("immersive-ar"): My room and Dimmed
// - what your hands do is in src/xr-view.js, the view's side; the two share the object xr, being one thread
// Used by itself on Meta's browser; ?xr=1 asks for it on any other browser with WebXR, ?xr=0 switches it off.
// (Worked out first for GEO-VR: its src/xr.js, src/device.js and src/view/xr-*.js.)
export const xr = { on: false, room: false, session: null, scheme: 'touch', device: '' };

// the device, from what the browser says of itself: for words only (Meta: not to be used to guess what works). A Quest 3
// and a 3S say the same.
export function deviceOf(ua = '', touch = 0) {
  if (/OculusBrowser|\bQuest\b/i.test(ua)) { const m = (ua.match(/Quest(?: (Pro|\d+S?))?/i) || [])[1]; return m === '3' ? 'Meta Quest 3 or 3S' : m ? 'Meta Quest ' + m : 'Meta Quest'; }
  return /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? 'iPad' : /Android/.test(ua) ? 'Android phone or tablet' : 'a computer'; }

// is this a headset? (Answered at once, with no wait, everywhere but on a headset's browser.)
export function xrFind(q) {
  xr.device = deviceOf(navigator.userAgent, navigator.maxTouchPoints);
  if (q === '0' || !navigator.xr || (q !== '1' && !/OculusBrowser|Quest/i.test(navigator.userAgent))) return null; /* (an Android phone's Chrome says yes to WebXR too, for its own Cardboard mode: the phone view stays there) */
  const can = (m) => navigator.xr.isSessionSupported(m).catch(() => false);
  return Promise.all([can('immersive-ar'), can('immersive-vr')]).then(([ar, vr]) => { xr.room = ar; xr.on = ar || vr; return xr.on; }); }

// the view on the page's own thread, with a worker's messages. The view answers with self.postMessage, which on a page is
// the window's: it is pointed at the page's side here. Nothing else on a headset's page uses the window's own.
export function viewOnPage() {
  const w = { onmessage: null, terminate() {} }, wait = []; let toView = null;
  window.postMessage = (data) => queueMicrotask(() => { if (w.onmessage) w.onmessage({ data }); });
  w.postMessage = (data) => { if (toView) queueMicrotask(() => toView({ data })); else wait.push(data); };
  import('./draw-worker.js').then(() => { toView = window.onmessage; window.onmessage = null; for (const data of wait.splice(0)) toView({ data }); })
    .catch((e) => { if (w.onmessage) w.onmessage({ data: { error: 'Drawing could not start: ' + ((e && e.message) || e) } }); });
  return w; }

// the headset session, asked for inside the press of the button (browsers allow it only then)
export async function xrStart(ended) {
  const s = await navigator.xr.requestSession(xr.room ? 'immersive-ar' : 'immersive-vr', { optionalFeatures: ['hand-tracking', 'local-floor'] }); xr.session = s;
  s.addEventListener('end', () => { if (xr.session === s) { xr.session = null; ended(); } });
  try { if (s.supportedFrameRates && [...s.supportedFrameRates].includes(72) && s.frameRate !== 72) s.updateTargetFrameRate(72).catch(() => {}); } catch (e) {} /* (Meta's own pace for most of its headsets, so a Quest 2 has the same time for each picture) */
  return s; }
export function xrStop() { const s = xr.session; xr.session = null; if (s) s.end().catch(() => {}); }

// the words on a headset: the apps say what a phone's viewer does (look, pinch, turn your head); here you point
export function xrWords(text) { const hand = xr.scheme === 'hands';
  return String(text || '').replace(/Pinch on it and turn your head to turn it/g, (hand ? 'Pinch' : 'Hold the trigger') + ' on it and move your hand to turn it').replace(/(?:Pinch|pinch) and turn your head to draw/g, (hand ? 'Pinch' : 'Hold the trigger') + ' and move your hand to draw')
    .replace(/Look (at|where)/g, 'Point $1').replace(/\bAim lower, at\b/g, 'Point lower, at').replace(/\bAim at\b/g, 'Point at')
    .replace(/\bPinch\b/g, hand ? 'Pinch' : 'Pull the trigger on').replace(/\bpinch\b/g, hand ? 'pinch' : 'pull the trigger').replace(/ on on /g, ' on '); }

// the start page, for a headset instead of a phone in a viewer
export function xrPage(device) { const $ = (id) => document.getElementById(id); $('phoneWords').hidden = true; $('lensBox').hidden = true; $('xrWords').hidden = false; $('xrDevice').textContent = device; $('go').textContent = 'Enter VR'; }
