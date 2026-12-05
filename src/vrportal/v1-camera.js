  // ---------- the rear camera: an excerpt, word for word, of VR Portal's v1/vr-engine.js (lines 349 to 452, at commit c459389) ----------
  // VRE.camera opens the rear camera as VR Portal does: the lens chosen (vrCamLens: Auto tries the ultra-wide first), 60
  // pictures a second where it can, zoomed out, and the ordinary camera if the wide one gives no picture. Run on the page.
  // Only these four lines are not VR Portal's.
  // ---------- the rear camera ----------
  // vid: the page's <video>; plainKey: the name under which "leave this phone on the ordinary camera" is remembered;
  // info: an object that is given .cam (the camera's name), .camFps (pictures a second it settled on), .camLens (the lens
  // asked for) and .camWide (whether the widest camera was found and used)
  // lens: a function giving the player's choice of lens: 'auto' (the widest, unless it has failed twice on this phone),
  // 'wide' (always try the widest, the fisheye view) or 'regular' (the ordinary rear camera, not zoomed out)
  VRE.LENSES = ['auto', 'wide', 'regular'];
  // the choice of lens on a setup page: radio buttons named "camLens" with those three values, kept for every game
  VRE.lensChoice = function () {
    const radios = [...document.querySelectorAll('input[name=camLens]')], saved = store.get('vrCamLens', 'auto');
    radios.forEach((r) => { r.checked = r.value === (VRE.LENSES.includes(saved) ? saved : 'auto'); r.onchange = () => store.set('vrCamLens', r.value); });
    return () => { const r = radios.find((x) => x.checked); return r && VRE.LENSES.includes(r.value) ? r.value : 'auto'; };
  };
  VRE.camera = function ({ vid, plainKey, info, lens }) {
    // One rear camera is opened: the widest one when the fisheye lens is chosen (or Auto has not seen it fail). The phone lists its rear cameras by name once the
    // camera is allowed. A separate ultra-wide (0.5x) camera is taken first; failing that, a combined camera ("Triple",
    // "Dual Wide") that can zoom out to the ultra-wide lens; failing that, the ordinary one. Whichever opens is then zoomed
    // out as far as it goes, and a candidate is kept only if it really is a rear camera.
    const camSize = { width: { ideal: 1280 }, height: { ideal: 720 } };
    // The camera is asked for 60 pictures a second where it can give them: the hand is then seen twice as often, so the
    // blade or crosshair is fresher and a fast hand moves less between sightings. It is a wish, not a demand, so a camera
    // that only does 30 still opens; and if a phone refuses the request outright, it is asked again without it.
    const openCam = (how) =>
      navigator.mediaDevices.getUserMedia({ audio: false, video: Object.assign({}, how, camSize, { frameRate: { ideal: 60 } }) })
        .catch(() => navigator.mediaDevices.getUserMedia({ audio: false, video: Object.assign({}, how, camSize) }));
    const stopCam = (st) => st.getTracks().forEach((t) => t.stop());
    async function zoomOut(track) {
      try {
        const z = track.getCapabilities && track.getCapabilities().zoom;
        if (z && z.min != null && track.getSettings().zoom > z.min) await track.applyConstraints({ advanced: [{ zoom: z.min }] });
      } catch (e) {}
    }
    async function startCamera() {
      // inside the home screen the camera is already open there, and is handed over as it is: nothing is asked for
      // again, and the picture does not stop and start
      const host = VRE.host;
      if (host && host.stream && host.stream.active) {
        // (a game that took the home's own video element as its picture has nothing to set up: it is already playing)
        if (vid !== host.video) {
          vid.srcObject = (host.video && host.video.srcObject) || host.stream;
          const pl = vid.play();
          if (pl && pl.catch) pl.catch(() => {});
        }
        Object.assign(info, host.info || {});
        for (let i = 0; i < 60 && vid.readyState < 2; i++) await new Promise((r) => setTimeout(r, 50));
        return host.stream;
      }
      let st = await openCam({ facingMode: { ideal: 'environment' } });
      let track = st.getVideoTracks()[0], switched = false;
      // The widest camera is tried unless it has failed to give a picture twice running on this phone. One failure is
      // not held against it (a phone can be slow to start a camera once), and a success wipes the slate.
      const fails = +store.get(plainKey, 0) || 0; // an earlier version saved true here after one failure; that counts as one
      const want = lens ? lens() : 'auto', tryWide = want === 'wide' || (want === 'auto' && fails < 2);
      info.camLens = want;
      info.camWide = want === 'regular' ? 'not asked for' : tryWide ? 'tried' : 'given up after two failures';
      if (want === 'regular' && /ultra/i.test(track.label || '')) {
        // the phone handed over its fisheye camera by itself: look for an ordinary rear one instead
        try {
          const plain = (await navigator.mediaDevices.enumerateDevices()).find((d) => d.kind === 'videoinput' && d.deviceId && /back|rear|environment/i.test(d.label) && !/ultra|front|selfie|tele/i.test(d.label));
          if (plain) { stopCam(st); st = await openCam({ deviceId: { exact: plain.deviceId } }); track = st.getVideoTracks()[0]; }
        } catch (e) {}
      }
      if (tryWide) try {
        const front = /front|selfie|facetime|user/i, cur = track.getSettings ? track.getSettings().deviceId : null;
        const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput' && d.deviceId && !front.test(d.label));
        const rank = (d) => (/ultra/i.test(d.label) ? 0 : /triple/i.test(d.label) ? 1 : /dual.*wide|wide.*dual/i.test(d.label) ? 2 : 9);
        const wider = cams.filter((d) => rank(d) < 9 && rank(d) < rank({ label: track.label || '' })).sort((x, y) => rank(x) - rank(y));
        for (const d of wider) {
          if (d.deviceId === cur) break;
          stopCam(st);
          let got = null;
          try { got = await openCam({ deviceId: { exact: d.deviceId } }); } catch (e) {}
          const facing = got && got.getVideoTracks()[0].getSettings ? got.getVideoTracks()[0].getSettings().facingMode : null;
          if (got && facing !== 'user') { st = got; track = st.getVideoTracks()[0]; switched = true; break; }
          if (got) stopCam(got);
          st = await openCam({ facingMode: { ideal: 'environment' } });
          track = st.getVideoTracks()[0];
        }
      } catch (e) {}
      if (track.readyState === 'ended') { st = await openCam({ facingMode: { ideal: 'environment' } }); track = st.getVideoTracks()[0]; }
      if (want !== 'regular') await zoomOut(track); // the ordinary lens is left at its own view
      // The video is started without waiting on it: a camera that opens but never gives a picture would otherwise hold
      // the game at the setup page for good. A wider camera that gives no picture within four seconds is given up for
      // this time: the ordinary camera is opened in its place, and the failure is counted.
      const pictures = async (ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (vid.readyState >= 2 && vid.videoWidth > 0) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
      const show = () => { vid.srcObject = st; const pl = vid.play(); if (pl && pl.catch) pl.catch(() => {}); };
      show();
      if (switched && !(await pictures(4000))) {
        store.set(plainKey, fails + 1);
        info.camWide = 'gave no picture';
        switched = false;
        stopCam(st);
        st = await openCam({ facingMode: { ideal: 'environment' } });
        track = st.getVideoTracks()[0];
        show();
      }
      if (!(await pictures(3000))) { stopCam(st); throw new Error('The camera gave no picture'); }
      if (switched) { store.set(plainKey, 0); info.camWide = 'in use'; }
      info.cam = track.label || '';
      info.camFps = (track.getSettings && Math.round(track.getSettings().frameRate || 0)) || 0; // what the camera settled on
      return st;
    }
    return { startCamera, stopCam };
  };
