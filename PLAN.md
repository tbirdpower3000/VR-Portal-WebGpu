# Plan

Each step is measured on the phone before the next starts. VR Portal stays unchanged until this version is better in
every way that is used.

| # | Step | Measured by |
|---|---|---|
| 1 | The room (camera picture), the tiles and the pointer, drawn with WebGPU in a background thread | Pictures a second, the share late, and the worst gap, against the VR Portal home on the same phone |
| 2 | Hand finding in a background thread of its own, sending only the hand's points | The view's late share with hands in view; how often the hand is found |
| 3 | Windows, with words drawn as shapes (signed-distance fonts) so they stay sharp at any distance | Words readable through the lenses at 2.3 degrees |
| 4 | Lens correction for the Cardboard viewer in the same pass as the drawing | Time to draw a picture |
| 5 | The styles and scenes, one at a time, rewritten in three.js's shading language (TSL) | Each against its VR Portal version |
| 6 | The tools: Bird tracker (BirdTrack plugs in as it is), Webcam, 3D viewer, the rest | Each tool's own checks |
| 7 | Settings and calibrations read from VR Portal's (both sites share saved settings) | Nothing to set up again |
| 8 | The phone report, the checks, and the grade before every push, as in VR Portal | |
| 9 | The games, through a small adapter, one at a time | Each game's driver |

Decided along the way:
- three.js r178 or later, its WebGPU renderer, which falls back to WebGL where WebGPU is missing.
- No build step: modules loaded by the browser.
