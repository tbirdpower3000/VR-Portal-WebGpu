// The gate before every push (node scripts/prepush.cjs), as VR Portal has one. Run it after the grade and the commit;
// push only when it says PASS, and as a command of its own (never in the same command as the checks: VR Portal learnt
// that three times). It refuses when:
//   - anything is left uncommitted, or main on GitHub has moved on since this was started from it;
//   - the app changed (src/, index.html, wasm/) but the version did not, or the version is missing from the README;
//   - the last commit of a new version has no "Grade: N%" line, or the grade is under 85;
//   - the Rust part's built file is not what its source makes (checked where Rust is installed);
//   - something private is in a file that is published;
//   - the quick set fails, or the matching set fails (the latter where VR Portal's folder is beside this one).
'use strict';
const { execSync, spawnSync } = require('child_process'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), sh = (c) => execSync(c, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
let refused = 0;
const line = (good, what, why) => { console.log((good ? '  ok       ' : '  REFUSED  ') + what + (!good && why ? '\n             ' + why : '')); if (!good) refused++; };

line(sh('git status --porcelain') === '', 'nothing is left uncommitted', sh('git status --porcelain').split('\n').slice(0, 4).join('; '));
try { sh('git fetch -q origin main'); } catch (e) {}
let moved = false; try { sh('git merge-base --is-ancestor origin/main HEAD'); } catch (e) { moved = true; }
line(!moved, 'main on GitHub has not moved on', 'fetch, read what came, and put this change on top of it');
const changed = sh('git diff --name-only origin/main HEAD').split('\n').filter(Boolean);
const app = changed.filter((f) => /^(src\/|index\.html|wasm\/)/.test(f));
const ver = (txt) => (/const VERSION = '([0-9.]+)'/.exec(txt) || [])[1];
const now = ver(fs.readFileSync(path.join(root, 'src/main.js'), 'utf8')); let then = '';
try { then = ver(sh('git show origin/main:src/main.js')); } catch (e) {}
line(!app.length || now !== then, 'the app changed, so its version did too', 'changed: ' + app.slice(0, 5).join(', ') + '; the version is still ' + now);
line(fs.readFileSync(path.join(root, 'README.md'), 'utf8').includes('- ' + now + ':'), 'the version (' + now + ') is in the README\'s list');
if (now !== then) {
  const msgs = sh('git log --format=%B origin/main..HEAD'), g = /Grade: (\d+)%/.exec(msgs);
  line(!!g && +g[1] >= 85, 'the new version is graded 85% or more (the grader skill)', g ? 'graded ' + g[1] + '%' : 'no "Grade: N%" line in the commits since main');
}
// the Rust part: built again and compared, where Rust is installed (E:\rust on the owner's PC; not on GitHub)
if (changed.some((f) => f.startsWith('rust/') || f.startsWith('wasm/'))) {
  const cargo = process.env.CARGO_HOME || 'E:\\rust\\cargo';
  if (fs.existsSync(cargo)) {
    const wasm = path.join(root, 'wasm/portal_core.wasm'), hash = () => crypto.createHash('sha256').update(fs.readFileSync(wasm)).digest('hex'), before = hash();
    const r = spawnSync(process.execPath, [path.join(root, 'scripts/build-rust.cjs')], { cwd: root, encoding: 'utf8' });
    const same = r.status === 0 && hash() === before; if (!same) try { sh('git checkout -- wasm/portal_core.wasm'); } catch (e) {}
    line(same, 'the Rust part\'s built file is what its source makes', r.status ? r.stderr.slice(0, 200) : 'build it (node scripts/build-rust.cjs) and commit the result');
  } else console.log('  (Rust is not installed here: the built file is not checked)');
}
// nothing private in what is published: the owner's own address and this PC's home folder (read here, from git's own
// settings and from the PC, so they are never written in a file), and anything that looks like a key
const tracked = sh('git ls-files').split('\n').filter((f) => /\.(js|cjs|html|md|json|yml|toml|rs)$/.test(f));
let email = ''; try { email = sh('git config user.email').toLowerCase(); } catch (e) {}
const home = require('os').homedir(), needles = [email, email && email.split('@')[0] + '@', home, home.split(path.sep).join('/')].filter((x) => x && x.length > 3).map((x) => x.toLowerCase());
const keyish = [/ghp_[A-Za-z0-9]{20,}/, /sk-[A-Za-z0-9]{20,}/];
const found = tracked.filter((f) => { const t = fs.readFileSync(path.join(root, f), 'utf8'), low = t.toLowerCase(); return needles.some((n) => low.includes(n)) || keyish.some((re) => re.test(t)); });
line(!found.length, 'nothing private or secret in the files that are published', found.join(', '));
// the checks
const run = (file, what) => { const r = spawnSync(process.execPath, [path.join(root, 'tests', file)], { cwd: root, encoding: 'utf8', timeout: 900000 }); const last = (r.stdout || '').trim().split('\n').pop(); line(r.status === 0, what + ': ' + last, r.status ? (r.stdout || '').split('\n').filter((l) => l.startsWith('FAIL')).slice(0, 3).join(' | ') : ''); };
run('quick.test.cjs', 'the quick set');
if (fs.existsSync(path.join(root, '..', 'VR-Portal', 'v2', 'vr-engine.js'))) run('match.test.cjs', 'the matching set'); else console.log('  (VR Portal is not beside this folder: the matching set is left to GitHub)');
if (fs.existsSync(path.join(root, '..', 'Zombie-Siege-VR', 'index.html')) && fs.existsSync(path.join(root, '..', 'VR-Portal', 'v1', 'vr-engine.js'))) run('games.test.cjs', 'the games set'); else console.log('  (the games are not beside this folder: the games set is left to GitHub)');
console.log(refused ? '\nREFUSED: ' + refused + ' thing' + (refused > 1 ? 's' : '') + ' to put right. Do not push.' : '\nPASS. Push now, as a command of its own, then read the result of the checks on GitHub.');
process.exit(refused ? 1 : 0);
