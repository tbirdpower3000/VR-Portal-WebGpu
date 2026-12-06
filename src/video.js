// Video, for the drawing thread: a screen in the room, a little above where you look when it opens, with its buttons in
// a window below it, as VR Portal's Video (its 12-video.js). YouTube plays only as a page of its own in a frame, never
// inside a 3D picture, so the screen itself is two YouTube players laid over the view on the page (src/video-page.js),
// one over each eye. This works out, at every picture, where the screen's middle falls in each eye, how big it is there
// and how it is tilted, so the page can put each player on it (through the lens fitting, its stretch run backwards).
// What plays: VR Portal's own choosing, run here word for word (src/vrportal/12-video-rec.js: with the owner's YouTube key,
// the followed makers' newest and videos like them, scored by what has been watched; the profile kept as VR Portal keeps
// it). As in VR Portal: the pasted link plays first (a playlist runs in its own order); with no link, the best of what is
// lined up; with nothing at all, a free film. A video played to its end, or left with Next or Less like this, teaches the
// profile, and the next one is chosen. Its sizes are VR Portal's: S, M, L (half the screen's width 0.42, 0.56 or 0.7 of
// its distance), 16 by 9; and its picture sizes, Sharpen and Edge (the black strip an iPhone leaves at the player's left).
// makeVideo(THREE, REC, store, post, room) -> { open(headQ, resume), close(), recenter(headQ), on, app(), choose(id), set(state),
//   ended(frac), listed(listId, ids), place(cam, eyeSpot, eyes), stats(), state }
//   post(msg): a message to the page ({ vid: ... });  room: { label(), step() } the surroundings, for the Room button

const SIZES = [0.42, 0.56, 0.7], QUAL = ['standard', 'high', 'top'], FIRST = 'aqz-KE-bpKQ', EDGE0 = [17, 30, 45], EDGE_STEP = 10, EDGE_MAX = 90;
export const vidId = (text) => { const t = String(text || '').trim(), m = /(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/.exec(t); return m ? m[1] : /^[\w-]{11}$/.test(t) ? t : ''; }; /* (VR Portal's) */
export const vidList = (text) => { const m = /[?&]list=([\w-]{10,})/.exec(String(text || '')); return m ? m[1] : ''; };

export function makeVideo(THREE, REC, store, post, room) {
  const half0 = +store.get('vrHomeVideoSize2', 0.56) || 0.56;
  const S = { on: false, yaw: 0, pitch: 0, size: Math.max(0, SIZES.indexOf(SIZES.reduce((a, b) => (Math.abs(b - half0) < Math.abs(a - half0) ? b : a)))), opened: 0, title: '', playing: false, ready: 0, sound: false, err: '', t: 0, d: 0,
    auto: false, list: '', id: '', q: 1, sharp: false, edge: 0, fromWall: false, advanced: 0, said: '', saidAt: 0, page: 'main', top: 0 };
  const q = new THREE.Quaternion(), c = new THREE.Vector3(), u = new THREE.Vector3(), f = new THREE.Vector3();
  const dir = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const clock = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const say = (t) => { S.said = t; S.saidAt = performance.now(); };
  const front = (headQ) => { f.set(0, 0, -1).applyQuaternion(headQ); S.yaw = Math.atan2(f.x, -f.z); S.pitch = Math.max(-0.14, Math.min(0.5, Math.asin(Math.max(-1, Math.min(1, f.y))) + 0.16)); }; /* (9 degrees above where you look; as VR Portal, kept between a little below and a little above level) */
  // on to the next video, chosen by VR Portal's rule; how: why this one is being left ('end', 'skip', 'less')
  const advance = (how, frac) => {
    REC.went(how, frac || 0);
    const v = REC.pick(Date.now(), Math.random());
    if (!v) { say('Nothing more is lined up. ' + (REC.st.err || (REC.on() ? 'Paste another link to start from.' : 'Add a YouTube key on VR Portal' + String.fromCharCode(8217) + 's start page for more.'))); return; }
    S.id = v.id; post({ vid: { load: v.id } }); REC.began(v); S.advanced++;
    if (REC.on() && REC.fresh().length < 5) REC.fill(v.id);
  };
  const api = {
    state: S,
    get on() { return S.on; },
    // resume: { id, t, single } (a card picked on the wall plays that one video; a new picture size reopens it where it was)
    open(headQ, resume) {
      if (S.on) return; front(headQ); S.page = 'main'; S.on = true; S.opened++; S.err = ''; S.ready = 0; S.playing = false; S.sound = false; S.title = ''; S.said = '';
      S.q = Math.max(0, Math.min(2, Math.round(+store.get('vrHomeVideoQ', 1)) || 0)); S.sharp = !!store.get('vrHomeVideoSharp', false);
      S.edge = Math.max(0, Math.min(EDGE_MAX, Math.round(+store.get('vrHomeVideoEdge' + S.q, EDGE0[S.q])) || 0));
      const link = String(store.get('vrHomeVideo', '') || ''), list = resume && resume.single ? '' : vidList(link), auto = !list;
      const lined = auto && !vidId(link) ? REC.pick(Date.now(), 1) : null;
      const id = (resume && resume.id) || vidId(link) || (list ? '' : lined ? lined.id : FIRST);
      S.list = list; S.auto = auto; S.id = id; S.fromWall = !!(resume && resume.single);
      post({ vid: { open: true, id, list, at: (resume && resume.t) || 0, half: SIZES[S.size], q: S.q, sharp: S.sharp, edge: S.edge } });
      if (auto) (REC.on() ? REC.fill(id === FIRST ? '' : id) : Promise.resolve()).then(() => { const v = REC.T.pool.find((p) => p.id === id); REC.began(v || { id }); if (REC.st.err) S.err = 'Auto-play: ' + REC.st.err; });
    },
    close() { if (!S.on) return; S.on = false; post({ vid: { open: false } }); },
    // Where the screen and its window stand, up and down, measured (the VR test room's neck rule: nothing to pick more than
    // 40 degrees down): the window's top just under the screen, its lowest button 39 degrees down at most, and the screen's
    // middle 18 degrees up at most (VR Portal's own limit). tall: the window's height in degrees (its first page, the taller). Returns the window's middle.
    halfH() { return (Math.atan(SIZES[S.size] * 0.5625) * 180) / Math.PI; },
    anchor(tall) { const h = api.halfH(), mid = Math.min(18, -39 + tall + 1 + h); /* (18 up at most: VR Portal's own limit for the screen's middle) */ S.pitch = (mid * Math.PI) / 180; S.top = mid - h - 1; S.anchorAgain = false; return S.top - tall / 2; },
    winMid(tall) { return S.top - tall / 2; },
    // straight ahead set afresh (Recenter): the screen comes back in front, as VR Portal's does
    recenter(headQ) { if (S.on) front(headQ); },
    set(st) { Object.assign(S, st || {}); },
    ended(frac) { if (S.auto && !S.list) advance('end', frac == null ? 1 : frac); },
    listed(listId, ids) { if (listId && ids && ids.length) REC.addList(listId, ids); },
    app() {
      const NL = String.fromCharCode(10), cur = REC.st.cur, ch = cur && REC.T.ch[cur.ch];
      const line = S.err || (performance.now() - S.saidAt < 3000 && S.said) || (S.ready < 2 ? 'Loading the video...' : S.title || 'Playing');
      const from = S.auto && ch ? 'From ' + (ch.name || 'this channel') + (ch.follow ? ' (following)' : '') : '';
      const B = (id, label, selected) => ({ id: 'vid:' + id, label, selected: !!selected });
      // VR Portal's buttons, on two pages so the window stays short (the VR test room's rule: nothing more than 40 degrees
      // down): what is used while watching, and behind Settings the rest. Three to a row.
      const main = [B('play', S.playing ? 'Pause' : 'Play'), B('back', 'Back 10 s'), B('fwd', 'On 10 s'), B('sound', S.sound ? 'Sound off' : 'Sound on'), B('prev', 'Previous'), B('next', 'Next')]
        .concat(S.auto ? [B('more', 'More like this'), B('less', 'Less like this')] : []).concat([B('settings', 'Settings')]);
      const settings = [B('size', 'Size ' + 'SML'[S.size]), B('room', 'Room: ' + (room ? room.label() : '-')), B('qual', 'Picture: ' + QUAL[S.q]), B('sharp', 'Sharpen: ' + (S.sharp ? 'on' : 'off'), S.sharp), B('edge', 'Edge: ' + S.edge), B('main', 'Back')];
      return { name: 'Video', width: 60, cols: 3,
        about: line + (S.d ? '  ' + clock(S.t) + ' of ' + clock(S.d) : '') + (from ? NL + from : ''),
        buttons: S.page === 'settings' ? settings : main };
    },
    choose(id) {
      const k = id.slice(4);
      if (k === 'settings' || k === 'main') { S.page = k === 'settings' ? 'settings' : 'main'; }
      else if (k === 'size') { S.size = (S.size + 1) % 3; store.set('vrHomeVideoSize2', SIZES[S.size]); post({ vid: { half: SIZES[S.size] } }); S.anchorAgain = true; }
      else if (k === 'next') { if (S.list) post({ vid: { ctl: 'next' } }); else if (S.auto) advance('skip', S.d ? S.t / S.d : 0); else say('One video only: paste a playlist link, or add a YouTube key, for more.'); }
      else if (k === 'prev') post({ vid: { ctl: S.list ? 'prev' : 'restart' } });
      else if (k === 'more') { const v = REC.st.cur; REC.went('more', 1); say(v && v.chName ? 'Following ' + v.chName : 'Noted'); }
      else if (k === 'less') { say('Noted: less of that'); advance('less', S.d ? S.t / S.d : 0); }
      else if (k === 'room') { const said = room && room.step(); if (said) say(said); }
      else if (k === 'qual') { S.q = (S.q + 1) % 3; store.set('vrHomeVideoQ', S.q); S.edge = Math.max(0, Math.min(EDGE_MAX, Math.round(+store.get('vrHomeVideoEdge' + S.q, EDGE0[S.q])) || 0)); post({ vid: { q: S.q, edge: S.edge } }); say('Picture: ' + QUAL[S.q]); }
      else if (k === 'sharp') { S.sharp = !S.sharp; store.set('vrHomeVideoSharp', S.sharp); post({ vid: { sharp: S.sharp } }); }
      else if (k === 'edge') { S.edge = S.edge + EDGE_STEP > EDGE_MAX ? 0 : S.edge + EDGE_STEP; store.set('vrHomeVideoEdge' + S.q, S.edge); post({ vid: { edge: S.edge } }); say(S.edge ? 'Edge ' + S.edge + ': pick it again if the black strip is still there' : 'Edge off'); }
      else post({ vid: { ctl: k } }); /* (play, back, fwd, sound: the players do them) */
    },
    // where the screen is in each eye this picture (cam: the head's camera, its quaternion the head's)
    place(cam, eyeSpot, eyes) {
      if (!S.on) return null;
      q.copy(cam.quaternion).invert();
      dir(S.yaw, S.pitch, c).applyQuaternion(q); dir(S.yaw, S.pitch + 0.05, u).applyQuaternion(q);
      const ahead = c.z < -0.25 && u.z < -0.2, half = SIZES[S.size];
      return eyes.map((side) => {
        if (!ahead) return { show: false };
        const a = eyeSpot(c, side), b = eyeSpot(u, side); if (!a || !b) return { show: false };
        const roll = Math.atan2(b.x - a.x, -(b.y - a.y)); /* (the screen's up, as drawn: 0 when upright) */
        return { show: true, x: +a.x.toFixed(1), y: +a.y.toFixed(1), w: +(2 * half * a.unit).toFixed(1), roll: +roll.toFixed(4) };
      });
    },
    // for the checks: a thin frame drawn in the 3D view exactly where the screen is meant to be (2.2 m off, its size), so the
    // players laid over the view can be measured against it
    debugFrame(scene, on) {
      if (!api.frame) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); api.frame = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: 0x00e5ff, depthTest: false, transparent: true })); api.frame.renderOrder = 40; scene.add(api.frame); }
      const half = SIZES[S.size], D2 = 2.2; api.frame.visible = !!on && S.on; dir(S.yaw, S.pitch, c);
      api.frame.position.copy(c).multiplyScalar(D2); api.frame.lookAt(0, 0, 0); api.frame.scale.set(2 * half * D2, 2 * half * 0.5625 * D2, 1); api.frame.updateMatrixWorld(true);
    },
    stats() { return { opened: S.opened, on: S.on, playing: S.playing, ready: S.ready, sound: S.sound, size: 'SML'[S.size], title: S.title, err: S.err, auto: S.auto, advanced: S.advanced, id: S.id, q: QUAL[S.q], sharp: S.sharp, edge: S.edge, key: REC.on(), lined: REC.fresh().length, said: S.said }; },
  };
  return api;
}
