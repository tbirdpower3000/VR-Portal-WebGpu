// VR Portal's own drawing code, run in the drawing thread. The files in src/vrportal/ are copied from VR Portal
// unchanged (06-home-card.js is an excerpt of 06-home.js, word for word); each is a block that adds to one shared VRE
// object, as they do inside VR Portal's engine. They are given what they would find there: three.js, a drawing surface
// (OffscreenCanvas, since a background thread has no page), the thread's own font list, the saved settings, and D.
// loadVRPortal(THREE, saved, onSave, files?) -> VRE      saved: VR Portal's saved settings (vrStyle, ...)

const ALL = ['01-sizes.js', '13-styles.js', '14-icons.js', '15-type.js', '18-viewer.js', '20-blocks.js', '32-tryout.js', '41-selftest.js', '26-badge.js', '27-tile.js', '28-water.js', '29-notebook.js', '30-inkworld.js', '06-home-card.js', 'v1-hands.js', '02-pinch.js', '22-tuning.js', '11-paint.js'];
const SITE = 'https://tbirdpower3000.github.io/VR-Portal/v2/vr-engine.js'; // (where VR Portal's engine lives: its typefaces are found beside it, in ../fonts/)

export async function loadVRPortal(THREE, saved = {}, onSave = () => {}, files = ALL) {
  const VRE = {}, D = Math.PI / 180;
  const document = { createElement: () => new OffscreenCanvas(1, 1), fonts: self.fonts || (self.document && self.document.fonts), /* (a headset's view runs on the page) */ currentScript: { src: SITE } };
  const store = { get: (k, d) => (k in saved ? saved[k] : d), set: (k, v) => { saved[k] = v; onSave(k, v); } };
  VRE.store = store; /* (some parts ask for it by this name, as in VR Portal's engine: Blocks keeps its table so) */
  const texts = await Promise.all(files.map(async (f) => [f, await (await fetch(new URL('./vrportal/' + f, import.meta.url))).text()]));
  for (const [f, src] of texts) {
    try { new Function('VRE', 'THREE', 'document', 'store', 'D', src)(VRE, THREE, document, store, D); }
    catch (e) { throw new Error(f + ': ' + ((e && e.message) || e)); }
  }
  return VRE;
}
