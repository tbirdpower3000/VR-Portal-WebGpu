// The Webcam (step 6), the page's side: the phone's camera, or what the wearer sees, sent straight to a PC on the same
// network (WebRTC, peer to peer), where VR Portal's own webcam.html shows it and OBS's Virtual Camera makes it a
// webcam. The sending is VR Portal's own code, src/vrportal/44-stream.js, copied unchanged and run here on the page
// (it needs the camera's stream, which a page holds). The two find each other by VR Portal's six-figure code, kept in
// VR Portal's own saved setting (vrStreamCode): a PC set up once for VR Portal finds this one too. A PC that asks to
// watch waits until the phone allows it. Nothing is fetched until the Webcam is started.
// makeStreamer({ camera, canvas, turn }) -> VR Portal's streamer (start, stop, setShow, newCode, allow, refuse, state...)

const PC_PAGE = 'https://tbirdpower3000.github.io/VR-Portal/webcam.html'; // (the PC's page is VR Portal's: one page for both)

export async function makeStreamer(o) {
  const VRE = { store: { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } } };
  const src = await (await fetch(new URL('./vrportal/44-stream.js', import.meta.url))).text();
  new Function('VRE', src)(VRE);
  const s = VRE.streamer(o);
  s.address = () => PC_PAGE + '?code=' + s.code; /* (VR Portal's code points at a webcam.html beside the page; here it is VR Portal's) */
  return s;
}
