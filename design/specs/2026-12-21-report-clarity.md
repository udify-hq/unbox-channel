# Spec: Report clarity fixes

- Source: the maintainer's review of a breakdown report from the Chrome extension, 2026-12-21 (items 1, 2, 4, 5, 6, 7 of that review)
- PRD: R3, R7, R8, R10, principles 3, 4 and 5
- Status: the maintainer asked for these fixes in the project chat. Spec approval is the maintainer's approval of the pull request.
- Amends: [2026-12-20-phase2-report-quality.md](2026-12-20-phase2-report-quality.md) (#235 drafts and launch slots), [2026-12-19-viewer-insights.md](2026-12-19-viewer-insights.md)

This change does not bump the version. Correlation, not cause. No model call. Fictional fixtures only.

## 1. Draft titles and launch titles

What the report printed: `Why back never to meet`, `Why sperm never whale to meet`, `Why make never a to meet a video`. #235 filled every `[…]` slot of the frame `why […] never […] to meet a […]` with one word of the subject, in order.

Now a draft follows the frame the way a real title of that frame does. Every word of that title stays. Only the topic slot takes the subject, and a `[number]` slot takes the placeholder. The topic slot is the `[…]` or `[name]` slot whose words change most across the frame's titles, then the widest, then the first. `A`/`an` before the subject follows its first letter. A frame with no such slot keeps its own words and changes only its `[number]` slot. A draft that matches a public title is still left out. Example: `Why You'd Never Want To Meet An Ember Squid`.

A topic group's subject leaves out the frame's wording (`meet` in the frame above). An idea with no measured subject gets no framed draft.

## 2. Viewer themes

What the report printed: `Viewer question: back (7 comments)`, then `idea`, `coming`, `deeper`, `terrifying`. A question was grouped by every single content word in it.

Now a question theme names a channel topic. A channel topic word is in at least 2 long-form titles and is not the wording of a measured title frame that has a `[…]` or `[name]` slot. In a run of adjacent content words, the theme runs from the first to the last channel topic word (`ember squid`). A loose word that names no channel topic is not a theme. A request is named after up to 4 words of the channel topic it asks for (`make a video about the hollow trench` gives `hollow trench`), otherwise after its phrase. Praise is grouped by its praise phrase.

The Channel Blueprint positioning lines and the production prompts print the first sample sentence of each viewer theme. The launch sequence takes a viewer request only when it names a topic, and takes no critique.

## 4. Catchphrases

A 5-word window that contains generic channel talk is not a catchphrase: a greeting, a thank-you for watching, a call to comment, subscribe or watch another video, in English and Vietnamese.

## 5. Repeats

A written next-video direction leaves out the idea's first line when that line is printed just above it. Evidence lists name at most 3 videos and say how many more (`REPORT.maxEvidence` goes from 10 to 3).

## 6. Numbers

Thumbnail prompts and the Channel Blueprint name the median brightness and contrast in plain words with their 0 to 1 scale: brightness under 0.35 is dark, from 0.65 bright; contrast under 0.3 is low, from 0.5 strong. These are fixed words for a measured number, not a judgment. The breakout line adds `N times the views of a typical video on this channel`. The English HTML no longer prints `(provisional)` after a label or in the chart legend, as the Vietnamese HTML already did. The stored `provisional` fields do not change, and the note stays in "About these numbers".

## 7. Visual style

The visual prompt is left out of the Next Video Blueprint when no visual line was measured. The report still says once, at the end, that visual style was not measured.

The report read `The preview images could not be read. 10 of 10 videos.`: the storyboard spec was read and a level chosen, and no frame could be measured. The extension bundle leaves out the WebAssembly WebP decoder (`extension/shims/webp.ts`), so a WebP sheet could not be decoded there. In a browser, `src/ingest/image.ts` now decodes WebP with the browser's own decoder (`createImageBitmap` and `OffscreenCanvas`). The picture stays in memory and is dropped after it is measured. Whether YouTube serves WebP sheets to the extension could not be checked from a cloud session, because YouTube refuses that read. A live run on the maintainer's machine confirms the fix.

## Quiet cases

- A frame whose titles do not follow it gives no framed draft, and the earlier fallbacks apply.
- Comments that name no channel topic give no question theme.
- A transcript with no sign-off keeps its catchphrases.
- A breakdown with measured visual lines keeps its visual prompt.
