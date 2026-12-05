// The Webcam (step 6), the drawing thread's side: its window and the sign that says the picture is going out. The
// sending itself is on the page (webcam-page.js); the two tell each other what they need: the window asks the page to
// start, stop, change what is shown, make a new code, or allow or refuse a PC; the page tells the window how it stands.
// As in VR Portal: while a PC asks to watch, the window shows only the question and the two answers, and opens itself if
// it was closed; while the picture is going out, a dark pill saying "Sending", with a red dot that breathes on a
// two-second sine, sits at the top of the view.
// makeWebcam(THREE, cam) -> { app(), choose(id) -> a request for the page or null, set(state), tick(nowMs), state }

const WORD = { off: 'Sends the phone camera, or what you see, to a PC as a webcam.', loading: 'Starting...', waiting: 'Ready: waiting for the PC.', sending: 'Sending to the PC.', error: 'Could not start.' };

export function makeWebcam(THREE, cam) {
  const st = { state: 'off', code: '', show: 'camera', asking: false, err: '', viewers: 0, address: '' };
  // the sign: one plane, drawn once (VR Portal's pill), and its red dot, a small mesh of its own
  const c = new OffscreenCanvas(512, 136), g = c.getContext('2d');
  g.fillStyle = 'rgba(14,16,22,0.88)'; g.beginPath(); g.moveTo(68, 4); g.lineTo(444, 4); g.arc(444, 68, 64, -Math.PI / 2, Math.PI / 2); g.lineTo(68, 132); g.arc(68, 68, 64, Math.PI / 2, Math.PI * 1.5); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.font = '600 80px "Inter", system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('Sending', 136, 72);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.09), new THREE.MeshBasicMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.02, 20), new THREE.MeshBasicMaterial({ color: 0xff3030, depthTest: false, depthWrite: false, transparent: true }));
  dot.position.set(-0.1275, 0, 0.001); dot.renderOrder = 72; sign.add(dot); sign.position.set(0, 0.65, -1.45); /* (24 degrees up: VR Portal's 14 covered the top of a tall window) */ sign.renderOrder = 71; sign.visible = false; cam.add(sign);
  let t0 = 0;
  const api = {
    state: st, sign,
    app() {
      const big = st.code ? 'Webcam: code ' + st.code.slice(0, 3) + ' ' + st.code.slice(3) : 'Webcam'; /* (the code in the title's larger letters, in every state: the owner could not see it on its own line, 5 Dec 2026) */
      if (st.asking) return { name: 'Webcam', title: big, width: 44, about: 'A PC wants to watch. Allow? It will see ' + (st.show === 'view' ? 'what you see.' : 'the camera.'), buttons: [{ id: 'cam:refuse', label: 'Refuse' }, { id: 'cam:allow', label: 'Allow' }] };
      const on = st.state !== 'off' && st.state !== 'error', code = st.code ? st.code.slice(0, 3) + ' ' + st.code.slice(3) : '(made at Start)';
      return { name: 'Webcam', title: big, width: 44, about: WORD[st.state] + (st.state === 'error' ? ' ' + st.err : '') + '\nCode: ' + code + '\nOn the PC open:\n' + (st.address || 'tbirdpower3000.github.io/VR-Portal/webcam.html').replace(/^https?:\/\//, '').replace(/\?.*$/, '').replace('/', '\n/') + '\nShowing: ' + (st.show === 'view' ? 'what you see' : 'the camera'),
        buttons: [{ id: 'cam:go', label: on ? 'Stop sending' : 'Start sending', selected: on, wide: true }, { id: 'cam:show', label: st.show === 'view' ? 'Show: what you see' : 'Show: the camera', wide: true }, { id: 'cam:new', label: 'New code', wide: true }] };
    },
    choose(id) {
      if (id === 'cam:go') return st.state === 'off' || st.state === 'error' ? 'start' : 'stop';
      return { 'cam:show': 'show', 'cam:new': 'new', 'cam:allow': 'allow', 'cam:refuse': 'refuse' }[id] || null;
    },
    set(s) { const was = st.state; Object.assign(st, s); sign.visible = st.state === 'sending'; if (sign.visible && was !== 'sending') { t0 = performance.now(); sign.scale.setScalar(0.8); } },
    tick(now) { if (!sign.visible) return; dot.material.opacity = 0.775 + 0.225 * Math.sin((now / 2000) * 2 * Math.PI); sign.scale.setScalar(0.8 + 0.2 * Math.min(1, (now - t0) / 300)); }, /* (the dot breathes; the pill grows from 0.8 to 1 in 0.3 s) */
  };
  return api;
}
