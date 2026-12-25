# Plan

Each step is measured on the phone before the next starts. VR Portal stays unchanged until this version is better in
every way that is used.

| # | Step | Measured by |
|---|---|---|
| 1 | The room (camera picture), the tiles and the pointer, drawn with WebGPU in a background thread | Pictures a second, the share late, and the worst gap, against the VR Portal home on the same phone |
| 2 | Hand finding in a background thread of its own, sending only the hand's points | The view's late share with hands in view; how often the hand is found |
| 3 | Windows, with words drawn as shapes (signed-distance fonts) so they stay sharp at any distance | Words readable through the lenses at 2.3 degrees |
| 4 | Lens correction for the Cardboard viewer in the same pass as the drawing | Time to draw a picture. Measured and not built: see below |
| 5 | The styles and scenes, one at a time, rewritten in three.js's shading language (TSL) | Each against its VR Portal version |
| 6 | The tools: Bird tracker (BirdTrack plugs in as it is), Webcam, 3D viewer, the rest | Each tool's own checks |
| 7 | Settings and calibrations read from VR Portal's (both sites share saved settings) | Nothing to set up again |
| 8 | The phone report, the checks, and the grade before every push, as in VR Portal | |
| 9 | The games, through a small adapter, one at a time | Each game's driver |

Decided along the way:
- three.js r178 or later, its WebGPU renderer, which falls back to WebGL where WebGPU is missing.
- No build step: modules loaded by the browser.
- As much of the number work as makes sense in Rust (WebAssembly, inside the threads); each heavy job in a thread of its own.
- Lens correction (step 4) was brought forward in 0.2.0, as VR Portal does it: each eye drawn into a picture of its
  own, then one pass through the lens's opposite stretch. Doing it in the same pass as the drawing is still to try.
- Step 2: the hand finder's first look builds its graphics-chip programs (about three seconds, measured on a desktop),
  and the whole graphics chip waits meanwhile. It is made on a blank picture while the start page shows. The first
  sight of a real hand may still cost a pause of its own (its second model starts then): not yet measured.
  On the phone (0.3.0): no pause showed after the first two seconds.
- Step 3: letters are drawn once into a sheet and turned into a distance field by the Rust part (Felzenszwalb and
  Huttenlocher's exact method); each line is one mesh, cut at the edge on the graphics chip. A window's programs are
  built by drawing one out of sight right after Start: built when the first window opened, they cost a 67 ms pause.
  The window is solid: see-through, as in VR Portal, let the tiles show through the words.
- 0.4.1: on the phone, 0.4.0 paused 1.2 s in its first seconds (lens pictures, letters, windows and their programs
  all made at Start). The drawing thread now starts with the page and draws everything once, out of sight, before
  Start (both with and without the lens, with a stand-in camera picture). On a desktop: 240 to 307 ms down to 53 ms.
- Step 4 is measured before it is built: 0.4.2 times the graphics chip on 30 pictures with the lens fitting and 30
  without, before Start. On a desktop the two are 0.71 and 0.67 ms (nothing to gain there); the phone decides.
  On the phone (5 Dec 2026, measured on the start page): 0.82 ms a picture with the fitting, 1.07 ms without, of
  the 16.7 ms a picture has. The fitting costs the graphics chip nothing worth saving, so the single pass is not
  built; the two-pass fitting (as VR Portal does it) stays. Step 4 is closed.
- Step 5, first part (0.5.0): VR Portal's dial (room, dimmed, scene, black), its still Sky (its own painting code)
  and Waves (its shader, rewritten in TSL; side by side with VR Portal's on r128, the same to within 1 of 255 in 99%
  of pixels). Every scene is drawn once both ways before Start; the windows' shapes share materials from a pool and
  a choice changes the window in place (a new material each time cost 27 to 40 ms). 0.5.1: the Sky was black (a
  sphere flipped by a scale of -1 has its inside hidden by WebGPU; the picture is flipped instead). 0.5.2: the
  Hangar, matched with VR Portal's from four directions; and the refresh fetches every file (tests/parts.test.cjs
  fails if one is left out), since the phone kept an old surroundings.js. 0.5.3: the Notebook (VR Portal's
  29-notebook.js and 30-inkworld.js copied unchanged into src/vrportal/ and run in the drawing thread; only the
  paper's shader rewritten), matched with VR Portal's from four directions.
- 0.6.0: the tiles and VR Portal's eight styles, drawn by VR Portal's own parts (src/vrportal/: 01, 13, 14, 15, 26,
  27, 28, 29, and 06-home-card.js, the lines of 06-home.js that draw a tile, word for word), loaded by
  src/vrportal-parts.js. Each style's tile picture matches VR Portal's real engine to within 1 of 255. Sizes as VR
  Portal's (15 by 10.5 degrees); the ring aims by a ray against the tiles; the aimed tile wears VR Portal's outline.
  One tile is redrawn a picture after a change of style; every style is drawn once before Start (the browser
  prepares each new kind of effect the first time, which held the view 80 ms). The Water style's moving
  water and its burst: 28-water.js's two shaders rewritten in TSL (src/water.js), one material for all vials with each
  tile's values read per tile; the same shapes and motion as VR Portal's, a little brighter (see-through colours mix
  in linear light here). Left for later: windows in each style's colours (they keep Glass's).
- Step 6, first tool (0.7.0): the Bird tracker. BirdTrack 0.7.0 (src/vendor/birdtrack.js, unchanged from the
  Bird-Tracking repository, commit 1712274) in a thread of its own (src/sky-worker.js), its graphics-chip step as in
  its own workerMain; pictures as video frames, one at a time, only while following; the head's turn in the picture's
  own axes (without the page's quarter turn, which the picture does not have); targets straight to the drawing thread,
  ringed where they are (src/skymarks.js), carried along their paths between looks. Started on the start page like
  the hand finder. VR Portal's saved settings: vrSkyRes, vrSkyCal-landscape and -portrait. Checked with a made-up sky
  (?skytest=1): a thing crossing at 10 degrees a second followed in 99% of looks, each ring within 0.2 degrees of it.
  Not yet: the close-up window, the recogniser (birds, animals), the zoom. Next tools: Webcam, 3D viewer.
- Step 6, second tool (0.8.0): the Webcam. VR Portal's 44-stream.js copied unchanged and run on the page (it needs
  the camera's stream; src/webcam-page.js), the PC pointed at VR Portal's own webcam.html; the window, the question
  when a PC asks, and the Sending sign in the drawing thread (src/webcam.js). The code is VR Portal's (vrStreamCode).
  Checked with VR Portal's webcam.html in a second browser: asked, allowed, the camera received at 1280x720, and
  what you see at 852x393 (captured from the canvas the drawing thread draws into); the view meanwhile 0% late, worst
  gap 14 ms. (With the PC page in a tab of the same browser, its loading paused the view 67 to 80 ms: the same
  graphics card; not so with a PC of its own.) The sign moved up to 24 degrees: VR Portal's 14 covered a tall
  window's top lines. Next tool: the 3D viewer.
- Step 6, third tool (0.9.0): the 3D viewer. VR Portal's 18-viewer.js unchanged, loaded with the other parts; its
  models are VR Portal's (models/index.json, fetched when shown; vrHomeModel shared). The rebuild gives it the pointer
  its home gives it (pinch on the model and turn the head to turn it) and a window below it (src/viewer.js).
  Opening a model first held the view 120 to 160 ms, whatever the model: the viewer adds its lights as a model opens
  and takes them away as it closes, and each change of the room's lights made three.js work out everything in the
  room afresh. The same lights now stay in the room for good; with that, pooling the model's materials took the
  first opening from 53 ms to 27 and the rest to 14 (each measured). The headset is opened once before Start, and
  each model is prepared in the background before it is shown. Step 6 done; not here yet from VR Portal's viewer:
  measures drawn on the model, the air flow and the heating run. Next: step 7, the settings carried over.
- Step 7 (0.10.0): VR Portal's saved settings that the rebuild's parts use. Already shared as each part came: the lens
  fitting and picture size (vrLens), the style (vrStyle), the surroundings (vrHomeSurround, vrHomeDark, vrHomeBackdrop),
  the Bird tracker (vrSkyRes, vrSkyCal-*), the Webcam (vrStreamCode, vrStreamShow), the last model (vrHomeModel).
  Now: the camera, opened by VR Portal's own code (src/vrportal/v1-camera.js, word for word from its v1 engine): the
  lens chosen (vrCamLens; Auto tries the ultra-wide first) and 1080p (vrHomeCam1080); the room drawn at the width of
  the lens that opened (100 degrees ultra-wide, 68 ordinary: the rebuild had assumed 100 without asking for that lens).
  Picking as in VR Portal: resting the ring for a second when no hand has been seen for three (vrHomeRest, on unless
  switched off), the ring filling as it runs and needing to leave before picking the same thing again; and the
  viewer's button (a tap on the screen). Not carried over yet, as the rebuild has no part that uses them: the tile
  order and layout (its tiles are a different set), video, paint, floor lines, gestures, two hands, the drawn hand, and
  the pinch VR Portal learns (vrPinchHands, used there only with 'Pinch learns' on; its usual levels, 0.30 and 0.48,
  are the rebuild's). Next: step 8, the report, the checks and the grade, as in VR Portal.
- Step 8 (0.11.0): tests/quick.test.cjs (24 checks, about 70 s: files, refresh list, version; ready, drawing, VR
  Portal's tiles, a window by pinch and Close, every scene, a style, the 3D viewer, the Webcam window, resting and
  the viewer's button, the report's lines, a second Start; the phone on its side; the Bird tracker on a made-up sky);
  tests/match.test.cjs (30 matches against VR Portal's own pictures: the scenes from several sides, the water, two
  tiles in each of the eight styles); scripts/prepush.cjs (the gate); .github/workflows/checks.yml (both on every
  push; VR Portal fetched for the matching set). Writing the quick set showed resting picked without VR Portal's
  arming rule (a window opening under the ring, a tile once armed staying armed): its rule is now here. The report
  itself was built up step by step and the quick set checks its lines. Next: step 9, the games through an adapter.
- Step 9, first game (0.12.0): the adapter (src/games.js) is VR Portal's own host, VRE_HOST, which its games already
  look for (VR Portal's 10-shell.js, play()): the game's page in a frame, lent the camera's video, a stand-in for its
  stream, the sound and the motion sensor; ready(), lookDown(), back(); home by looking down at your feet or holding
  the button for 1.5 s. The games are not changed. While one plays, the rebuild draws nothing and looks for nothing.
  Every page VR Portal's list marks as able to run inside its home is a game here: Skeet VR, Fruit Slicer, the Atlas,
  Sky, Zombie Siege, Sailing (tests/games.test.cjs: 19 checks with all of them beside; a game a check cannot find is
  said, not failed; GitHub fetches them all). The Sky turns looking down off, as in VR Portal: the button is the way
  home there. All of VR Portal's
  games now run here (Blocks since 0.16.0).
- Step 9, the hand finder lent (0.13.0): src/lend-hands.js gives a game the rebuild's own hand finder, in the shape VR
  Portal's home lends its own (one hand; two hands, with the look for hands held apart). The finder works in its own
  thread and a game asks for an answer at once, so each ask sends the newest camera picture and the game is given the
  newest answer back: at most one camera picture behind. While a game plays the thread looks for two hands in the
  whole picture. Checked with the stand-in hand (Zombie Siege, one gun and two) and once with the real finder on this
  PC's graphics card (no hand in the test picture: answered, nothing found, no error). Found on the way: Fruit
  Slicer brings back its saved blade only inside the iPhone app, so "Both hands" chosen on its card does not hold,
  in VR Portal's home as here (Fruit Slicer's own code, not changed here).
- Step 9, a game's own choices (0.14.0): VR Portal's apps.json lists each game's choices; they are shown on the game's
  window, two to a row (a lone one takes the row), labelled as VR Portal's card labels them, and saved under the names
  the game reads, so a choice made here or in VR Portal holds in both. Checked: "Both hands" picked on Zombie Siege's
  window is saved, and the game starts with a gun for each hand.
- Streaming the games (0.15.0): while a game plays, the Webcam's "what you see" is the game's own picture (the largest
  canvas in its page), and the home's again after; the sending part (src/vrportal/44-stream.js, VR Portal 2.99.14's)
  follows a change of canvas within a second. Checked live once against VR Portal's PC page: the home (dark), Sailing
  (light) while it played, the home again; the games set checks which picture is chosen.
- Step 9, Blocks (0.16.0), the last game: VR Portal's own Blocks (src/vrportal/20-blocks.js) run unchanged in the drawing
  thread (src/blocks.js), given a stand-in pointer, the room's lasting lights, and its window to the right of the table.
  Two things three.js's WebGPU drawing needed that VR Portal's WebGL did not: the blocks of a colour are one instanced
  shape, whose store of places WebGPU sizes at its first drawing (VR Portal starts it at none, so one block showed);
  the wrapped three.js gives the shape its full room for its first drawings. And the table made anew at each opening
  held the view up to 250 ms; it is made once before Start and kept, hidden when closed (14 ms worst after). Quick set:
  five Blocks checks, one reading the picture itself. Step 9 is done: every game VR Portal has runs here.
- Step 6, the rest of the tools, one at a time. Recenter (0.17.0): as VR Portal's, no window of its own: where you face
  becomes straight ahead and a short note says so. Setting straight ahead afresh (here, back from a game, the phone
  turned) jumped the head's direction, which the Rust head prediction read as a fast turn and carried the view past for
  a tenth of a second; it now forgets the readings before (head_reset, with a Rust check). Left: Video, Objects,
  Second screen.
- HVAC calculator (0.18.0): a page of VR Portal's that cannot run inside a home; as in VR Portal, its window offers
  Open, which leaves for it (the browser's Back comes back).
- Try-out (0.19.0): VR Portal's own (src/vrportal/32-tryout.js, unchanged) through src/tryout.js; the list is this
  rebuild's (tryout.json: what these sessions left waiting for the phone), its answers kept under vrwgTryout, apart
  from VR Portal's. The report's Try-out line carries them back. The list is kept by hand here (VR Portal writes its own
  from STATE.md); an answered thing is taken off it.
- Self-test (0.20.0): VR Portal's own (src/vrportal/41-selftest.js, unchanged) run in the drawing thread through
  src/selftest.js, so it counts the drawing thread's own pictures. Steps as VR Portal's, for what is here: the home
  still, each scene, the 3D viewer, Blocks (VR Portal's wind tunnel, Paint and drone finder are not here yet). On this
  PC's graphics card every step held 75 a second (the screen's own rate), none late, worst gap 14 ms.
- Room measure (0.21.0): VR Portal's (written in its home page, so its working is brought over into src/room.js),
  kept under vrRoom. A pinch on nothing marks a corner where the ring is, if it is 4 degrees or more below level; the
  distance is the eye height over the tangent of the angle down. The plan from above stands beside the window
  (0.21.1). Not here yet: VR Portal's floor drawn from the marks (09-floor.js).
- Paint (0.22.0): VR Portal's own (src/vrportal/11-paint.js, unchanged) through src/paint.js, with the pieces of VR
  Portal's engine it needs copied word for word: v1's hand cursors, steadying filter and pinch rule (src/vrportal/
  v1-hands.js, three excerpts with their line ranges), v2's 02-pinch.js and 22-tuning.js. No window of its own: its
  tools are on the sheet. The page now also hands the drawing thread Paint's saved brush and aim and the Tuning numbers
  (vrPaintMode, vrPaintAim, vrTune). Checked: a stroke by the head, Undo, Clear, Close (quick set); the stand-in hand
  drawing in hand mode; no pause on opening (14 ms worst). Not checked: a real hand, and both hands.
- Video, first part (0.23.0, on the branch video until the rest is done): the owner chose the rebuild's own Video over
  running VR Portal's 12-video.js (which reaches into VR Portal's own windows). Two YouTube players on the page, one
  over each eye (src/video-page.js), moved at every picture to where the drawing thread works out the screen falls in
  that eye (src/video.js, and eyeSpot in the drawing thread: the lens fitting's stretch run backwards by Newton's
  method), each kept to its own eye's half. The window of buttons below the screen. VR Portal's saved link (vrHomeVideo)
  plays; with none, its free film. Checked with a stand-in YouTube (quick set, four checks). Still to come: what plays
  next (VR Portal's chooser with the owner's YouTube key) and the wall of thumbnails; the screen does not yet follow a
  Recenter.
- Video, the rest (0.23.0): VR Portal's own choosing of what plays next run in the drawing thread word for word
  (src/vrportal/12-video-rec.js, its lines 25-151), with its saved profile and key; a video played to its end, or left
  with Next or Less like this, teaches it, and the next plays. The wall (src/video-wall.js): VR Portal's three shelves,
  six cards a page, YouTube's own pictures, drawn as a picture of its own (the windows carry words only), solid, at the
  windows' distance so its smallest words are 2.4 degrees. VR Portal's 14 buttons, three to a row (windows can now lay
  out 3 or 4 to a row: cols). Recenter brings the screen back in front. Measured on this PC with real YouTube: the view
  came out at half its rate (38 a second) in about half the runs from the moment the players appeared; hiding them for
  half a second clears it every time (a one-picture blink does not), so it is done once as they appear, and again if
  the view runs well under its best; then 75 a second, 6 runs of 6. The pause as a video starts: 107 ms in most runs
  (VR Portal on the same PC: 147-160). Without the lens fitting the screen is placed through the eye cameras themselves.
  Not tried: the iPhone's strip (Edge), the phone.
- Video, the tiles put away (0.23.1, the owner: "can we have tiles disappear while we are using the video app"): while
  the wall or the screen is open, the tiles (and the Water style's water) are hidden and nothing aims at them; closing
  the screen goes back to the wall, and closing the wall brings them back.
- The VR test room's rules (0.24.0), applied to every window and to Video's wall, measured (each window reports its own
  layout in degrees; the wall measures itself; two quick checks): capitals at least 2.3 degrees (every window had 1.9 in
  its words and 2.0 on its buttons: the letter sizes had been set as the size of the type, of which capitals are 0.73),
  things to pick 3 degrees across, words within 90% of their place (windows now widen to fit; Blocks' and Settings' did
  not fit), a degree between places, nothing more than 30 degrees to the side, 15 up or 40 down (Video's lowest button
  had been 60 down: its buttons are now on two pages, three to a row, and the window is placed by measurement under the
  screen; the wall, 77 degrees wide, is now 62, two cards to a row, four to a page). Also: the tile highlight goes with
  the tiles; the report has a Video placement line, because on the iPhone the picture stood small and to the left of
  the screen (6 Dec 2026, the owner's photo; not seen here at the iPhone's size in Chrome: the next report will say why).
- The 3D viewer's model in a window of its own (0.25.0, the owner: "lets put the 3-d model in it's own window"): a glass
  frame just behind the model (windows.js: frame; 40 by 26 degrees at 1.45 m), its name in a tab on its top edge so the
  model never hides it; the tiles put away while it is open; its buttons three to a row, their window placed by
  measurement just under the frame (lowest button 38 degrees down). Found by the new check: closing the viewer's window
  any way but its own Close left the model open (and so the tiles away); the model now goes with its window, as
  Blocks and Video do.
- Settings (0.26.0), VR Portal's choices that the rebuild had none of: Style (one button stepping through), Layout (Rows,
  or the Wall: src/tile-wall.js, VR Portal's arrangement made here, as its 17-wall.js needs VR Portal's own home of tiles;
  sized to the VR test room's rules: tiles at 85%, 72 degrees across, top row 14 up, the bar 33 down; Continue holds the
  tile last opened, the time and date, and Try-out and Self-test, which VR Portal's wall has no place for; a saved
  'wheel', VR Portal's newer layout, shows as Rows), Camera (back or front: the page reopens it; the front is mirrored, as
  in VR Portal), Camera picture (720p or 1080p, asked of the camera that is open), Rest to pick. All kept under VR
  Portal's own names. Not here: VR Portal's other Settings (Hands, Two hands, Depth, Gestures, Floor lines, Finger
  brush, Show my hand, Lead the search, Dev view, Status, About, Tuning).
- Meta Quest (0.29.0, the owner: "then make the Vr-portal work in the meta quest too"): WebXR in the headset's browser.
  A WebXR session belongs to the page's own thread and three.js r178 draws it with WebGL only, so on a headset the drawing
  file runs on the page (src/xr.js: which device, the session, a stand-in for the thread) and src/xr-view.js gives the
  head, the eyes and the hands; the phone keeps its background thread and WebGPU. The session shows your room behind
  (immersive-ar) where the headset can, so "My room" is the headset's own view of it and needs no camera. Controls are
  Meta's own layout: point, trigger or A picks, B or Y back, X or menu Settings, sticks turn 45 degrees; a pinch picks with
  bare hands. No lens fitting there: the headset does its own. Room measure takes your eye height from the headset's
  floor. Left out for now: the games and Video (pages of their own beside the view, which a session does not show), the
  Webcam and the Bird tracker (the phone's camera). Checked with Meta's emulator (tests/quest.test.cjs: 22 checks) and not
  on a Quest; next: the owner's report from the headset (pictures a second, late share, comfort).
