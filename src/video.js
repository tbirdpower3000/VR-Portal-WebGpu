// Video, for the drawing thread: a screen in the room, a little above where you look when it opens, with its buttons in
// a window below it. YouTube plays only as a page of its own in a frame, never inside a 3D picture, so the screen itself
// is two YouTube players laid over the view on the page (src/video-page.js), one over each eye. This works out, at every
// picture, where the screen's middle falls in each eye, how big it is there and how it is tilted, so the page can put
// each player on it: through the lens fitting when it is on (its stretch run backwards: where on the phone's screen a
// direction is drawn), or through each eye's plain view when it is off. As VR Portal's Video does (its 12-video.js,
// placeVideo), with its sizes: S, M, L (half the screen's width 0.42, 0.56 or 0.7 of its distance), 16 by 9.
// makeVideo(THREE) -> { open(headQ), close(), on, app(), choose(id) -> a request for the page or null, set(state),
//   place(eyeSpot) -> [{ x, y, k, roll, show }, ...] , stats(), state }
//   eyeSpot(dirInView, side) -> { x, y, unit } or null: where a direction (in the head's own axes) is drawn for an eye,
//   in the canvas's points, and how many points one unit of tangent is there (given by the drawing thread)

const SIZES = [0.42, 0.56, 0.7];

export function makeVideo(THREE) {
  const S = { on: false, yaw: 0, pitch: 0, size: 1, opened: 0, title: '', playing: false, ready: 0, sound: false, err: '', t: 0, d: 0, link: false };
  const q = new THREE.Quaternion(), c = new THREE.Vector3(), u = new THREE.Vector3(), f = new THREE.Vector3();
  const dir = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const clock = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const api = {
    state: S,
    get on() { return S.on; },
    // opened straight ahead of where you look, a little above it; its window of buttons below
    open(headQ, size) { f.set(0, 0, -1).applyQuaternion(headQ); S.yaw = Math.atan2(f.x, -f.z); S.pitch = Math.max(-0.2, Math.min(0.5, Math.asin(Math.max(-1, Math.min(1, f.y))) + 0.16)); /* (9 degrees above where you look) */ if (size != null) S.size = size; S.on = true; S.opened++; },
    close() { S.on = false; },
    set(st) { Object.assign(S, st || {}); },
    app() {
      const NL = String.fromCharCode(10), line = S.err ? S.err : S.ready < 2 ? 'Loading the video...' : S.title || 'Playing';
      return { name: 'Video', width: 46, pitchShift: -Math.round((Math.atan(SIZES[S.size] * 0.5625) * 180) / Math.PI + 22), /* (below the screen, clear of it: the players are laid over everything, and the window is three rows of buttons tall) */
        about: line + (S.d ? NL + clock(S.t) + ' of ' + clock(S.d) : '') + (S.link ? '' : NL + 'Paste a YouTube link on VR Portal' + String.fromCharCode(8217) + 's start page to watch your own.'),
        buttons: [{ id: 'vid:play', label: S.playing ? 'Pause' : 'Play' }, { id: 'vid:sound', label: S.sound ? 'Sound off' : 'Sound on' },
          { id: 'vid:back', label: 'Back 10 s' }, { id: 'vid:fwd', label: 'On 10 s' },
          { id: 'vid:next', label: 'Next' }, { id: 'vid:size', label: 'Size ' + 'SML'[S.size] }] };
    },
    choose(id) { if (id === 'vid:size') { S.size = (S.size + 1) % 3; return { size: SIZES[S.size], sizeIndex: S.size }; } return { ctl: id.slice(4) }; },
    // where the screen is in each eye this picture (cam: the head's camera, its quaternion the head's)
    place(cam, eyeSpot, eyes) {
      if (!S.on) return null;
      q.copy(cam.quaternion).invert();
      dir(S.yaw, S.pitch, c).applyQuaternion(q); dir(S.yaw, S.pitch + 0.05, u).applyQuaternion(q);
      const front = c.z < -0.25 && u.z < -0.2, half = SIZES[S.size];
      return eyes.map((side) => {
        if (!front) return { show: false };
        const a = eyeSpot(c, side), b = eyeSpot(u, side); if (!a || !b) return { show: false };
        const roll = Math.atan2(b.x - a.x, -(b.y - a.y)); /* (the screen's up, as drawn: 0 when upright) */
        return { show: true, x: +a.x.toFixed(1), y: +a.y.toFixed(1), w: +(2 * half * a.unit).toFixed(1), roll: +roll.toFixed(4) };
      });
    },
    stats() { return { opened: S.opened, on: S.on, playing: S.playing, ready: S.ready, sound: S.sound, size: 'SML'[S.size], title: S.title, err: S.err }; },
  };
  return api;
}
