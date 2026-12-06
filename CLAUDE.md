# Working in VR-Portal-WebGpu

The WebGPU rebuild of tbirdpower3000's VR Portal (../VR-Portal). The owner's standing rules are VR Portal's
(`../VR-Portal/CLAUDE.md`) and apply here too:

- The owner is not a programmer: plain words, few questions, working results.
- Public text (README, pages) is plain, accurate and professional; no claims of testing that did not happen.
- Never claim something was tried on a phone: the test rig is a desktop browser.
- Smooth comes before sharp; the head comes before the hand.
- Before a push (step 8, 6 Dec 2026): `node tests/quick.test.cjs` (about 70 s), and `node tests/match.test.cjs` when the
  look changed (24 s; needs ../VR-Portal: what is drawn, matched with VR Portal's own pictures). Grade with VR Portal's
  grader skill (full, half or nothing per line; 85% or more, no hard stop), put `Grade: N%` in the commit, then
  `node scripts/prepush.cjs` must say PASS (it also runs `node tests/games.test.cjs` when the games are beside this folder). Push as a command of its own; read GitHub's Checks after (fix or revert at once if red).
- A fault the quick set missed earns one new check in it. Checks are not proven by breaking a fix on purpose (VR Portal's pause).
- Big files of data and test output go on D: (C: is full).

Here:
- The plan is PLAN.md; each step is measured on the phone before the next.
- COMPARISON.md logs VR Portal (old) against this rebuild (new): every phone report from either adds a row (the owner,
  5 Dec 2026: "keep a log of the old software from the new"). Figures only: no device model, no names.
- three.js r178 from jsDelivr (pinned). Workers cannot use import maps: import by full address.
- In the installed Chrome (Playwright `channel: 'chrome'`) WebGPU uses the RTX 3060; Playwright's own Chromium gives
  only a software stand-in (SwiftShader).
