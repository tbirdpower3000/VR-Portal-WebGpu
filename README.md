# VR Portal (WebGPU)

A rebuild of [VR Portal](https://github.com/tbirdpower3000/VR-Portal), the phone VR home screen, drawn with WebGPU and
built so the view never waits for anything else the phone is doing.

Site: https://tbirdpower3000.github.io/VR-Portal-WebGpu/

## Status

Early work in progress. VR Portal itself is unchanged and remains the version to use.

The first step draws the room, the tiles and the pointer with WebGPU, in a background thread of their own. On the
owner's iPhone it drew 54 pictures a second, none of them late. With rotation lock on, the page now turns the view a
quarter turn when the phone goes on its side into the viewer, so each eye gets its own half of the screen.
Each eye's picture is fitted to the 2015 Cardboard's lenses with the same figures as VR Portal, and the lens
settings are shared with it.

The second step finds the hand in a background thread of its own, with Google's MediaPipe hand finder on the
graphics chip. The hand's points are steadied and the pinch is read by a part written in Rust, and they go straight to
the drawing thread. A pinch while the ring is on a tile picks it; nothing opens yet. The hand finder gets ready while
the start page is showing, so its one-off start-up pause does not reach the view.

The third step adds windows. A pinch on a tile opens its window, with the app's short description from VR Portal;
looking at Close and pinching closes it. The words are drawn from a distance field, made once by the Rust part from
letters in VR Portal's typeface, so they stay sharp at any size and distance; the window's shape is worked out on the
graphics chip the same way.

The fifth step brings VR Portal's surroundings across. The Surroundings tile chooses your room, your room dimmed, a
scene in its place, or black. The scenes so far are VR Portal's still Sky, its moving Waves in three palettes
(Tide, Heather, Ember), its Hangar, a workshop hall, and its Notebook, the scene drawn in pen on a ruled page with a
boat and gulls that move; Waves, the Hangar and the Notebook's paper are rewritten in three.js's shading language,
and the Notebook's drawing is VR Portal's own code.

The tiles are VR Portal's too: each is drawn by VR Portal's own code in one of its eight styles (Glass, Paper,
Neon, Colour, Plain, Studio, Water, Notebook), chosen in the Settings window and shared with VR Portal. Drawn side by
side with VR Portal's own engine, every style matches it. The Water style's water moves as in VR Portal: it sloshes as
you turn, ripples when aimed at, and bursts over the window when a tile opens. Drawn side by side with VR Portal's own, each matches it to within one step of colour. The choices are
shared with VR Portal.

## On a Meta Quest

Open the site in the headset's own browser (Meta Quest Browser) and press Enter VR. The app sees which device it is on and
uses that device's own controls; on a phone nothing changes.

- Point with a controller or a hand: a short beam shows the way and a ring sits where it lands.
- The trigger, A, or a pinch picks. Held, it draws in Paint and turns a model in the 3D viewer; the grip turns a model too.
- B or Y goes back. X or the menu button opens Settings.
- Push either stick to the side to turn by 45 degrees. Recenter puts the home ahead of where you are.

"My room" there is the headset's own view of your room. The 3D viewer, Blocks, Paint, Room measure, Surroundings,
Recenter, HVAC and Settings work; the games, Video, the Webcam and the Bird tracker, which are built on a phone's camera
or screen, are left out for now.

It has been checked with Meta's headset emulator in a desktop browser, not on a real Quest, so its speed and comfort there
are not known yet.

## Versions

- 0.29.0: A first version for the Meta Quest: Enter VR in the headset's own browser, with the Quest's own controls (point and pull the trigger, or point and pinch with bare hands). The app sees which device it is on; the phone's view and controls are as they were. Checked with a headset emulator, not on a real Quest.
- 0.28.0: Each tool (Blocks, Video, Paint, Room measure, Objects, 3D viewer, Bird tracker) now has the room to itself: the tiles step away while its window is open and come back when you close it. The home's own windows, such as Settings and Webcam, still open over the tiles. When the tiles come back, the tile under the ring is not opened until you look away from it and back. Fixed: Blocks no longer reopens its window three seconds after a Clear if you have closed it.
- 0.27.0: Settings tidied into four sections (Controls, Look, Camera, About this app), each with only a few choices and a Back button. New choices, kept under VR Portal's own names: Hands (on or off), Show my hand, Finger brush (Paint), and Depth (the tile you aim at stands a little nearer). A Status page (pictures a second, the hand, the camera, the version) and an About page. A switch that is on now has a lighter face; gold is kept for the button you are aiming at.
- 0.26.0: Settings, as VR Portal's: the style, Layout (the tiles in rows, or the Wall: Continue, Games and Tools panels
  with the home's own tiles beneath and a clock), the back or front camera, the camera picture at 720p or 1080p, and
  Rest to pick. Each is shared with VR Portal.
- 0.25.0: the 3D viewer's model stands in a window of its own, a glass frame with its name on top, and the tiles are
  put away while it is open; its buttons sit just under it, within easy reach.
- 0.24.0: every window's words made larger (capitals 2.3 degrees tall, the rule for reading through the lenses), and
  windows widen to fit their buttons; Video's buttons on two pages and its window kept within easy reach; the wall of
  videos made squarer, four to a page, with larger words.
- 0.23.1: while Video is in use (its wall or its screen), the tiles are put away; they come back when the wall closes.
- 0.23.0: Video: the wall of videos to choose from (YouTube's own pictures), and a YouTube screen in the room with its
  buttons below, as in VR Portal. What plays next is VR Portal's own choosing, with your YouTube key; your pasted link,
  your profile and its settings are shared with VR Portal.
- 0.22.0: Paint, VR Portal's own: a sheet to draw on, with the head or the hand; its colours, widths, Eraser, Undo,
  Clear and Close on the strip along its foot. Its saved brush is shared with VR Portal.
- 0.21.1: Room measure's plan seen from above, beside its window, as in VR Portal.
- 0.21.0: Room measure, as in VR Portal: look at the foot of a corner and pinch; gold posts stand at the marks, and
  the window gives the corners' distances, the walls and the floor's area. The marks are shared with VR Portal.
- 0.20.0: Self-test, as in VR Portal: a bot goes through the home, each scene, the 3D viewer and Blocks, and
  measures how smoothly this phone draws each; the figures go out in the report.
- 0.19.0: Try-out, as in VR Portal: what is waiting to be tried on the phone, one thing at a time in the viewer,
  answered Good, Needs work or Remove; the answers go out in the report. The list is this version's own (tryout.json).
- 0.18.0: the HVAC calculator's tile offers Open, which leaves for its own page, as in VR Portal.
- 0.17.0: Recenter: pinch its tile and where you face becomes straight ahead, with a short note, as in VR Portal.
  The view no longer jumps past where you look when straight ahead is set afresh (also on coming back from a game).
- 0.16.0: Blocks, VR Portal's building game, the last of its games: a table below eye level to build on, a block at
  a time; what is built is kept, and shared with VR Portal. With it, every game VR Portal has can be played here.
- 0.15.0: the Webcam's "what you see" sends the game while one is playing, and the home again after (as VR Portal
  2.99.14).
- 0.14.0: a game's own choices are on its window, made before Play, as on VR Portal's card (Skeet's aim, Fruit
  Slicer's blade, Zombie Siege's six). They are kept where the game reads them, and shared with VR Portal.
- 0.13.0: the games are lent the hand finder that is already running, as VR Portal's home lends its own, so a game
  starts without loading one of its own. One hand, both hands, and the look for two hands held apart.
- 0.12.0: step 9: VR Portal's games run here through an adapter, unchanged: Skeet VR, Fruit Slicer, the Planetary
  Atlas, Sky, Zombie Siege and Sailing. A game runs in a frame, lent the camera, the sound and the motion sensor;
  looking down at your feet or holding the viewer's button comes back.
- 0.11.2: Start pressed straight after Stop works (it could make a second drawing thread that replaced the first).
- 0.11.1: Stop lets go of the last camera picture before closing the drawing thread (GitHub's first checks found it).
- 0.11.0: step 8, the checks: a quick set and a matching set (what is drawn, side by side with VR Portal's own
  pictures), run before each push and on GitHub after it; resting the ring picks only what the head was turned to, as
  in VR Portal.
- 0.10.0: step 7, settings carried over from VR Portal: its camera (the lens chosen, 1080p if chosen), with the room
  drawn at that lens's width; picking by resting the ring and by the viewer's button, as there.
- 0.9.1: the Webcam's code is in its window's title, in larger letters, whatever the window shows.
- 0.9.0: the 3D viewer: VR Portal's own viewer and models, pulled apart, gone through part by part and turned by
  hand. Step 6 done.
- 0.8.0: the Webcam: the phone's camera, or what you see, sent to a PC as a webcam, with VR Portal's own code and its
  PC page; a PC must be allowed on the phone first.
- 0.7.0: the Bird tracker: BirdTrack follows small things moving against the sky, in a background thread of its own
  with its heaviest step on the graphics chip, and each is ringed where it is in the room.
- 0.6.0: VR Portal's tiles and its eight styles, drawn by VR Portal's own code; the style is chosen in the Settings
  window and shared with VR Portal, the Water style's water moving as there. Step 5 done.
- 0.5.3: VR Portal's Notebook scene, its drawing made by VR Portal's own code, its boat and gulls moving as there.
- 0.5.2: VR Portal's Hangar scene. "Get the newest version" now refreshes every file of the page (it missed the
  newer ones, so the mended Sky could stay black on a phone), and a new version fetches every file afresh once by itself.
- 0.5.1: the Sky scene shows again (it was all black): drawn side by side with VR Portal's Sky, it now matches.
- 0.5.0: the Surroundings window: your room, dimmed, a scene or black, shared with VR Portal; VR Portal's Sky and
  Waves (Tide, Heather, Ember), Waves rewritten for WebGPU. Windows can hold several choices.
- 0.4.2: while it gets ready, the page times the graphics chip drawing with and without the lens fitting, and
  the report gives both.
- 0.4.1: the view, the lens fitting, the letters and a window are all made before Start, while the start page
  shows, so the first seconds after Start no longer pause; the start page says when it is ready. Each Start makes a
  report of its own.
- 0.4.0: windows, opened by a pinch on a tile and closed by a pinch on Close; words drawn sharp at any size from a
  distance field made in Rust.
- 0.3.0: hand finding in a background thread of its own, the hand steadied and its pinch read in Rust; a pinch on
  a tile picks it. The hand finder gets ready before Start.
- 0.2.0: each eye's picture fitted to the Cardboard's lenses, as in VR Portal (the setting and picture size are
  shared with it); a "Get the newest version" button on the start page.
- 0.1.1: with rotation lock on, the view turns a quarter turn when the phone goes sideways into the viewer.
- 0.1.0: the room, the tiles and the pointer, drawn with WebGPU in a background thread; head prediction in Rust.

## How it differs from VR Portal

- **The view draws in a background thread.** Nothing else on the page, such as hand finding, can make a picture late.
- **WebGPU,** through a current three.js (r178). Where WebGPU is not offered, three.js falls back to WebGL by itself.
- **The camera picture is handed to the graphics chip as a video frame,** without first being drawn into a picture of
  its own.
- **The hand is found in a thread of its own** and sent straight to the drawing thread, not through the page.
- **Number work in Rust,** compiled to WebAssembly and run inside the threads: head prediction, the hand's smoothing and the pinch.
- **The sky tracker has a thread of its own too:** BirdTrack, from the Bird-Tracking project, sends what it follows
  straight to the drawing thread.
- **Plain modules,** loaded directly by the browser, with no build step.

The order of the work is in [PLAN.md](PLAN.md). Phone results for VR Portal and this rebuild are logged side by side in
[COMPARISON.md](COMPARISON.md).

## The Webcam

The Webcam tile sends the phone's camera, or what you see, to a PC on the same network, where VR Portal's webcam
page shows it and OBS can turn it into a webcam. The phone and the PC find each other through a public introduction
service (PeerJS) using a six-figure code; the picture itself goes directly between them and is not recorded. A PC
that asks to watch waits until it is allowed on the phone.

## Checks

Two sets of checks run before each change is published and again on GitHub after it: a quick set (the app starts,
draws, opens and closes its windows, picks by pinch, rest and the viewer's button, and its tools work), and a matching
set, in which each scene and each tile style is drawn beside VR Portal's own and compared pixel by pixel. A third set
plays VR Portal's games here.

## Requirements

A phone browser with WebGPU and OffscreenCanvas in a background thread: Safari from iOS 26, or a current Chrome. The
page says if either is missing.

## Licence

Apache 2.0, as VR Portal. BirdTrack comes from the Bird-Tracking project, unchanged. The words are set in Inter (SIL Open Font Licence), loaded from VR Portal's own copy. The
hand finder is Google's MediaPipe (Apache 2.0).
