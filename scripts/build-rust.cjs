// Builds the Rust part (rust/portal-core) to WebAssembly and puts it in wasm/, where the page and its workers load it.
//   node scripts/build-rust.cjs          builds (release, wasm32-unknown-unknown) and copies wasm/portal_core.wasm
//   node scripts/build-rust.cjs --test   also runs the Rust checks on this machine first
// Rust is installed on E:\rust (CARGO_HOME, RUSTUP_HOME); the built file is committed, so the site needs no build step.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), rust = path.join(root, 'rust');
const env = Object.assign({}, process.env, { CARGO_HOME: process.env.CARGO_HOME || 'E:\\rust\\cargo', RUSTUP_HOME: process.env.RUSTUP_HOME || 'E:\\rust\\rustup' });
env.PATH = path.join(env.CARGO_HOME, 'bin') + path.delimiter + env.PATH;
const cargo = (args) => execFileSync('cargo', args, { cwd: rust, env, stdio: 'inherit', shell: process.platform === 'win32' });
if (process.argv.includes('--test')) cargo(['test', '--release', '-q']);
cargo(['build', '--release', '--target', 'wasm32-unknown-unknown', '-q']);
const out = path.join(rust, 'target', 'wasm32-unknown-unknown', 'release', 'portal_core.wasm');
fs.mkdirSync(path.join(root, 'wasm'), { recursive: true }); fs.copyFileSync(out, path.join(root, 'wasm', 'portal_core.wasm'));
console.log('wasm/portal_core.wasm: ' + fs.statSync(path.join(root, 'wasm', 'portal_core.wasm')).size + ' bytes');
