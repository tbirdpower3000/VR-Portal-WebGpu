# Working in VR-Portal-WebGpu

The WebGPU rebuild of tbirdpower3000's VR Portal (../VR-Portal). The owner's standing rules are VR Portal's
(`../VR-Portal/CLAUDE.md`) and apply here too:

- The owner is not a programmer: plain words, few questions, working results.
- Public text (README, pages) is plain, accurate and professional; no claims of testing that did not happen.
- Never claim something was tried on a phone: the test rig is a desktop browser.
- Smooth comes before sharp; the head comes before the hand.
- Grade each change with VR Portal's grader skill before pushing (85% or more, no hard stop); push alone; read GitHub after.
- Big files of data and test output go on D: (C: is full).

Here:
- The plan is PLAN.md; each step is measured on the phone before the next.
- COMPARISON.md logs VR Portal (old) against this rebuild (new): every phone report from either adds a row (the owner,
  5 Dec 2026: "keep a log of the old software from the new"). Figures only: no device model, no names.
- three.js r178 from jsDelivr (pinned). Workers cannot use import maps: import by full address.
- In the installed Chrome (Playwright `channel: 'chrome'`) WebGPU uses the RTX 3060; Playwright's own Chromium gives
  only a software stand-in (SwiftShader).
