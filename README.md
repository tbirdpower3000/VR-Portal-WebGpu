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

## Versions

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
- **Plain modules,** loaded directly by the browser, with no build step.

The order of the work is in [PLAN.md](PLAN.md). Phone results for VR Portal and this rebuild are logged side by side in
[COMPARISON.md](COMPARISON.md).

## Requirements

A phone browser with WebGPU and OffscreenCanvas in a background thread: Safari from iOS 26, or a current Chrome. The
page says if either is missing.

## Licence

Apache 2.0, as VR Portal.
