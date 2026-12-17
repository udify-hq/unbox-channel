# One report layout

Spec: `design/specs/2026-12-17-one-report-layout.md`. Issue #178.

1. A channel of 40 fictional videos has a measured usual level. The test in `test/few-video-headlines.test.ts` expects "What we can already tell" after the headline and before the usual-level figure, and the headline stays the breakout count. `src/report/headline.ts` builds those bullets without the few-video gate. The headline still uses the gate.
2. The same file's channel of 12 videos still shows the section and still has no usual-level figure. A channel of 1 video still omits the median comparison.
3. A measured channel whose titles do not repeat a frame omits the title-frame bullet. The other bullets that have a number stay.
4. `src/explain.ts` says the section is on every channel. README.md, ROADMAP.md and docs/PRD.md say the same. No version bump.
