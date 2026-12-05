// Every file in src/ and wasm/ must be in the page's PARTS list, or "Get the newest version" (and the fetch made once
// on a new version) leaves the phone's old copy of it in place. 5 Dec 2026: the Sky stayed black on the phone after it
// was mended, because src/surroundings.js was not in the list.   node tests/parts.test.cjs
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8'), m = /const PARTS = \[([^\]]*)\]/.exec(main);
if (!m) { console.log('FAIL: no PARTS list in src/main.js'); process.exit(1); }
const listed = m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, ''));
const files = ['src', 'wasm'].flatMap((d) => fs.readdirSync(path.join(root, d)).filter((f) => /\.(js|wasm)$/.test(f)).map((f) => d + '/' + f));
const missing = files.filter((f) => !listed.includes(f));
if (missing.length) { console.log('FAIL: not in PARTS: ' + missing.join(', ')); process.exit(1); }
console.log('ok: all ' + files.length + ' files are in PARTS');
