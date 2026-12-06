// The games (step 9), the page's side: the adapter. VR Portal's games already know how to run inside a home screen:
// a game's page, opened in a frame, looks for window.VRE_HOST on the page around it (VR Portal's engine, VRE.host) and,
// finding it, starts at once with what it is lent, with no start page and nothing asked again. This gives the games
// that host, as VR Portal's home does (its 10-shell.js, play()):
//   video   the camera's own video element, playing: a game uses it as its picture
//   stream  a stand-in for the camera that cannot be switched off (a game stops its camera when it goes out of sight,
//           and being taken away is going out of sight: that once switched the home's own camera off)
//   audio   a sound player, already allowed (made at Start, from a touch)
//   info    what is known of the camera; ready(): the game says it is running, and is shown
//   lookDown(on), back(): looking at your feet goes home (a game where looking down is part of play can turn it off)
// The way home, as in VR Portal: look down at your feet, or hold the viewer's button, for a second and a half; a card in
// each eye says so, and fills while you do. The motion sensor's readings are passed into the frame.
//   hands, hands2   the rebuild's hand finder, lent (lend-hands.js): one hand, or both; none while it is not ready,
//           and then a game loads its own, as on a page of its own
// makeHost({ video, stream, info, audio, pitch, lend, onShown, onBack, root }) -> { play(url, name), back(), playing }

const LOOK_DOWN = -48, HOLD_MS = 1500;

export function makeHost(o) {
  let G = null;
  const card = document.createElement('div');
  card.style.cssText = 'position:fixed;inset:0;z-index:70;pointer-events:none;display:none;font:600 15px system-ui,sans-serif;color:#e9eef5';
  card.innerHTML = [0, 1].map((k) => '<div style="position:absolute;bottom:18%;left:' + (k ? 75 : 25) + '%;transform:translateX(-50%);background:rgba(14,16,22,0.86);border-radius:10px;padding:8px 14px;text-align:center;width:min(38%,300px);box-sizing:border-box"><span></span><div style="height:4px;margin-top:6px;background:rgba(255,255,255,0.18);border-radius:2px"><b style="display:block;height:100%;width:0;background:#ffd88a;border-radius:2px"></b></div></div>').join('');
  document.body.appendChild(card);
  const say = (text, part) => { card.style.display = text ? 'block' : 'none'; if (!text) return; card.querySelectorAll('span').forEach((s) => { s.textContent = text; }); card.querySelectorAll('b').forEach((b) => { b.style.width = Math.round(100 * Math.max(0, Math.min(1, part || 0))) + '%'; }); };
  const api = {
    get playing() { return G; },
    play(url, name) {
      if (G) return G;
      const fr = document.createElement('iframe');
      fr.allow = 'camera; microphone; gyroscope; accelerometer; magnetometer; xr-spatial-tracking; autoplay; fullscreen; screen-wake-lock';
      fr.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:60;background:#000;opacity:0;pointer-events:none';
      G = { frame: fr, url, name, shown: false, t0: performance.now(), lookDown: true, readyMs: -1 };
      // the game's own picture: the largest canvas showing in its page, for the Webcam's "what you see" while it plays (as
      // VR Portal 2.99.14 does)
      G.canvas = () => { try { let best = null, area = 0; fr.contentDocument.querySelectorAll('canvas').forEach((c) => { const r = c.getBoundingClientRect(), a = r.width * r.height; if (a > area && c.width > 0 && getComputedStyle(c).display !== 'none') { area = a; best = c; } }); return best; } catch (e) { return null; } };
      let downSince = 0, pressSince = 0, hintUntil = 0;
      const watch = () => {
        if (!G || !G.shown) return;
        const t = performance.now(), pitch = o.pitch();
        downSince = G.lookDown && pitch < LOOK_DOWN ? downSince || t : 0;
        const held = Math.max(downSince ? t - downSince : 0, pressSince ? t - pressSince : 0);
        if (held >= HOLD_MS) return api.back();
        if (held > 250) say('Going home…', held / HOLD_MS);
        else if (t < hintUntil) say(G.lookDown ? 'To go home: look down at your feet, or hold the button' : 'To go home: hold the button', 0);
        else say('', 0);
      };
      const press = () => { pressSince = performance.now(); }, lift = () => { pressSince = 0; };
      const show = () => {
        if (!G || G.shown) return;
        G.shown = true; G.readyMs = Math.round(performance.now() - G.t0); fr.style.opacity = '1'; fr.style.pointerEvents = 'auto';
        hintUntil = performance.now() + 5000; G.watch = setInterval(watch, 100);
        try { const w = fr.contentWindow; w.addEventListener('pointerdown', press, true); w.addEventListener('pointerup', lift, true); w.addEventListener('pointercancel', lift, true); } catch (e) {}
        if (o.onShown) o.onShown(G);
      };
      const pass = (e) => { try { const w = fr.contentWindow; if (w && w.DeviceOrientationEvent && e.alpha != null) w.dispatchEvent(new w.DeviceOrientationEvent('deviceorientation', { alpha: e.alpha, beta: e.beta, gamma: e.gamma, absolute: e.absolute })); } catch (x) {} };
      window.addEventListener('deviceorientation', pass); G.pass = pass;
      const st = o.stream(), lent = o.lend ? o.lend() : null; if (lent) lent.start(); G.lent = lent;
      window.VRE_HOST = {
        hands: lent ? lent.one : null, hands2: lent ? lent.two : null,
        video: o.video(),
        stream: st ? { active: true, id: st.id, lent: true, getTracks: () => [], getAudioTracks: () => [], getVideoTracks: () => st.getVideoTracks().map((t) => ({ label: t.label, kind: t.kind, readyState: t.readyState, getSettings: () => t.getSettings(), getCapabilities: () => (t.getCapabilities ? t.getCapabilities() : {}), applyConstraints: async () => {}, stop() {} })) } : null,
        audio: o.audio(), info: o.info(),
        ready: show,
        lookDown(on) { if (!G) return true; if (on != null) { G.lookDown = !!on; if (!G.lookDown) downSince = 0; } return G.lookDown; },
        back: () => api.back(),
      };
      G.timer = setTimeout(show, 15000); /* (a game that never says it is running is shown anyway) */
      fr.src = url; document.body.appendChild(fr);
      return G;
    },
    back() {
      if (!G) return;
      const g = G; G = null; window.VRE_HOST = null;
      if (g.lent) { g.handLooks = g.lent.looks; g.handAnswers = g.lent.answers; g.lent.stop(); }
      window.removeEventListener('deviceorientation', g.pass); clearInterval(g.watch); clearTimeout(g.timer); say('', 0);
      g.frame.remove();
      const v = o.video(), real = o.stream(); /* (whatever the game did on its way out, the picture is put back as it was) */
      if (v && real && v.srcObject !== real) { v.srcObject = real; const pl = v.play(); if (pl && pl.catch) pl.catch(() => {}); } else if (v && v.paused) { const pl = v.play(); if (pl && pl.catch) pl.catch(() => {}); }
      g.secs = g.shown ? Math.round((performance.now() - g.t0 - Math.max(0, g.readyMs)) / 1000) : 0;
      if (o.onBack) o.onBack(g);
    },
  };
  return api;
}
