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
async function browser(extra = []) {
  const { chromium } = playwright(), args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-webgpu', ...extra];
  if (!process.env.CI) try { return await chromium.launch({ channel: 'chrome', args }); } catch (e) {}
  return chromium.launch({ args });
}
let bad = 0, good = 0;
const ok = (what, cond, got) => { console.log((cond ? 'ok   ' : 'FAIL ') + what + (got != null ? '  (' + String(typeof got === 'string' ? got : JSON.stringify(got)).slice(0, 220) + ')' : '')); if (cond) good++; else bad++; return !!cond; };
const done = (name, t0) => { console.log((bad ? bad + ' FAILED, ' : '') + good + ' of ' + (good + bad) + ' ' + name + ' passed, in ' + Math.round((Date.now() - t0) / 1000) + ' seconds.'); return bad; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = { root, playwright, serve, browser, ok, done, wait };
