// The self-test: a bot goes through the scenes and the heavier windows, each for a few seconds, and counts the pictures
// this phone draws meanwhile (how many a second, how many late, over 25 ms, and the longest gap). It is VR Portal's own,
// src/vrportal/41-selftest.js, run unchanged in the drawing thread, which has its own picture clock: so its figures are
// of the drawing itself, on this phone's graphics chip. It never turns the view; it opens things in front of you.
// The figures go out in the report. The steps follow VR Portal's: the home still, each scene, the 3D viewer, and Blocks.
// makeSelftest(VRE, home) -> { app(), choose(id), go(), lines(), state }
//   home: { surr, viewer, blocks, note(text) }    note: a short word in front of you as each step starts (or '' to clear)

export function makeSelftest(VRE, home) {
  const T = VRE.selftest(), S = { runs: 0, fast: false };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const steps = () => {
    const L = [{ name: 'the home, still', ms: 3000 }], s = home.surr;
    if (s) { const was = { now: s.state.now, value: s.state.value, dark: s.state.dark };
      s.names.forEach((n) => L.push({ name: 'scene: ' + n, ms: 2000, start() { s.choose(n); s.dark(false); s.set(1); }, end() { s.choose(was.now); s.dark(was.dark); s.set(was.value); } })); }
    // (what the bot opens is not counted in the report as opened by you)
    if (home.viewer) { let n = 0; L.push({ name: '3D viewer', ms: 3000, async start() { n = home.viewer.state.opened; await home.viewer.open(); for (let k = 0; k < 40 && home.viewer.state.busy; k++) await wait(100); }, end() { home.viewer.close(); home.viewer.state.opened = n; } }); }
    if (home.blocks) { let n = 0; L.push({ name: 'Blocks', ms: 2000, start() { n = home.blocks.state.opened; home.blocks.open(); }, end() { home.blocks.close(); home.blocks.state.opened = n; } }); }
    return L;
  };
  const api = {
    T, state: S,
    app() {
      const r = T.results, NL = String.fromCharCode(10);
      const about = T.running ? 'Running: step ' + (T.at + 1) + ' of ' + T.total + '...' : r.length ? 'Done: ' + r.length + ' steps. The figures are in the report too.' + NL + r.slice(-6).map((x) => x.name + ': ' + x.fps + ' a second, ' + x.late + '% late' + (x.err ? ' (error)' : '')).join(NL)
        : 'A bot opens the scenes, the 3D viewer and Blocks, about 20 seconds, and measures how smoothly this phone draws each. The view stays yours: keep looking ahead.';
      return { name: 'Self-test', width: 46, about, buttons: [{ id: 'self:run', label: T.running ? 'Running...' : r.length ? 'Run again' : 'Run the self-test', wide: true }] };
    },
    async go() {
      if (T.running) return T.results; S.runs++;
      const L = steps();
      await T.run(L.map((s, i) => Object.assign({}, s, { start() { home.note('Self-test ' + (i + 1) + ' of ' + L.length + ': ' + s.name, S.fast ? 400 : (s.ms || 3000) + 300); return s.start ? s.start() : null; } })), { fast: S.fast });
      home.note(''); return T.results;
    },
    lines() { return T.lines(); },
  };
  return api;
}
