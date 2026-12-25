// What the checks share: Playwright (from this folder if installed, as on GitHub; else from VR Portal's folder beside
// this one, where it is installed already), a small server for this folder, a browser, and ok/FAIL lines.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const root = path.join(__dirname, '..');
function playwright() {
  for (const at of [root, path.join(root, '..', 'VR-Portal', 'tests'), path.join(root, '..', 'VR-Portal')]) { try { return require(require.resolve('playwright', { paths: [at] })); } catch (e) {} }
  throw new Error('Playwright is not installed (npm install --no-save playwright@1.48.0)');
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.cjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png' };
// serves the given folders: { '/': this folder } unless told otherwise; paths outside a folder are refused
function serve(map = { '/': root }) {
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  const srv = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
    const k = keys.find((p) => u.startsWith(p)); if (!k) { r.writeHead(404); return r.end(); }
    const base = path.resolve(map[k]), f = path.resolve(base, '.' + u.slice(k.length - (k.endsWith('/') ? 1 : 0)));
    if (!f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  return new Promise((res) => srv.listen(0, '127.0.0.1', () => res({ srv, base: 'http://127.0.0.1:' + srv.address().port })));
}
// the installed Chrome where there is one (the real graphics card, WebGPU); on GitHub, Playwright's own (WebGL)
// where jsDelivr cannot be reached, NPM_DIR (a node_modules folder holding the same versions) stands in for it
const local = (b) => { const dir = process.env.NPM_DIR; if (!dir) return b; const make = b.newContext.bind(b);
  b.newContext = async (o) => { const c = await make(o); await c.route('https://cdn.jsdelivr.net/npm/**', (r) => { const f = path.join(dir, new URL(r.request().url()).pathname.slice(5).replace(/@\d+\.\d+\.\d+/, '')), at = fs.existsSync(f) && fs.statSync(f).isDirectory() ? path.join(f, 'vision_bundle.mjs') : f;
    return fs.existsSync(at) ? r.fulfill({ path: at, contentType: at.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });
    // (and VR Portal's own site from its folder, VRP_DIR)
    const vrp = process.env.VRP_DIR; if (vrp) await c.route('https://tbirdpower3000.github.io/VR-Portal/**', (r) => { const f = path.join(vrp, decodeURIComponent(new URL(r.request().url()).pathname).replace('/VR-Portal/', '')); return fs.existsSync(f) && !fs.statSync(f).isDirectory() ? r.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 404 }); });
    return c; }; return b; };
async function browser(extra = []) { return local(await launch(extra)); }
// (NO_WEBGPU=1: WebGL, as on GitHub, where a newer browser offers WebGPU with no graphics card behind it)
async function launch(extra) {
  const { chromium } = playwright(), args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(process.env.NO_WEBGPU ? ['--disable-features=WebGPU'] : ['--enable-unsafe-webgpu']), ...extra];
  if (!process.env.CI) try { return await chromium.launch({ channel: 'chrome', args }); } catch (e) {}
  return chromium.launch({ args });
}
let bad = 0, good = 0;
const ok = (what, cond, got) => { console.log((cond ? 'ok   ' : 'FAIL ') + what + (got != null ? '  (' + String(typeof got === 'string' ? got : JSON.stringify(got)).slice(0, 220) + ')' : '')); if (cond) good++; else bad++; return !!cond; };
const done = (name, t0) => { console.log((bad ? bad + ' FAILED, ' : '') + good + ' of ' + (good + bad) + ' ' + name + ' passed, in ' + Math.round((Date.now() - t0) / 1000) + ' seconds.'); return bad; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = { root, playwright, serve, browser, ok, done, wait };
