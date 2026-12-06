// Try-out: what is waiting to be tried on the phone, one thing at a time, in the viewer. What it is, how to get to it,
// what to look for; then Good, Needs work or Remove, and on to the next not yet answered. The answers are kept on the
// phone and go out as one line of the report ("Try-out: answered 3 of 10 :: keep: ... | tune: ... | remove: ...").
// It is VR Portal's own Try-out, src/vrportal/32-tryout.js, run unchanged; the list is this rebuild's own (tryout.json,
// beside index.html), and its answers are kept under a name of its own (vrwgTryout), apart from VR Portal's, whose list
// is of other things.
// makeTryout(VRE, listUrl) -> { app(), choose(id), line(), state }

const WORD = { keep: 'Good', tune: 'Needs work', remove: 'Remove' };

export function makeTryout(VRE, listUrl) {
  const T = VRE.tryout({ key: 'vrwgTryout' }), S = { state: 'Fetching the list...', asked: false, answers: 0 };
  const fetchList = () => { if (S.asked) return; S.asked = true; return fetch(listUrl, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))).then((j) => { T.load(j && j.list); S.state = ''; }, (e) => { S.asked = false; S.state = 'The list could not be fetched (' + String((e && e.message) || e).slice(0, 60) + '). Close and open it again.'; }); };
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 3).replace(/\s+\S*$/, '') + '...' : s);
  const api = {
    T, state: S, ready: () => fetchList() || Promise.resolve(),
    app() {
      const c = T.now();
      if (S.state || !c) return { name: 'Try-out', width: 46, about: S.state || 'Nothing is waiting to be tried.' };
      const NL = String.fromCharCode(10);
      return { name: 'Try-out', width: 50,
        about: c.n + ' of ' + c.of + (T.left ? ' (' + T.left + ' still to answer)' : ' (all answered: thank you)') + NL + cut(c.thing, 90) + NL + 'How: ' + cut(c.how, 110) + NL + 'Look for: ' + cut(c.look, 160),
        buttons: ['keep', 'tune', 'remove'].map((v) => ({ id: 'try:' + v, label: WORD[v], selected: c.said === v })).concat([{ id: 'try:back', label: 'Back' }, { id: 'try:skip', label: 'Skip' }]) };
    },
    choose(id) {
      const v = id.slice(4);
      if (WORD[v]) { if (T.say(v)) S.answers++; } else if (v === 'back') T.step(-1); else if (v === 'skip') T.step(1);
    },
    line() { return T.list.length ? T.line() : 'Try-out: not opened'; },
  };
  return api;
}
