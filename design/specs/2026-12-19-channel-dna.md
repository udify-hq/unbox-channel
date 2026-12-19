# Spec: Channel DNA summary card

- Issue: [#208](https://github.com/udify-hq/unbox-channel/issues/208)
- PRD: R1, R8
- Status: written for this issue. The maintainer asked for the full implementation in chat. Spec approval stays the maintainer's chat approval of the pull request head SHA.
- Builds on: [2026-12-19-small-channel-thresholds.md](2026-12-19-small-channel-thresholds.md), [2026-12-19-report-wording.md](2026-12-19-report-wording.md), [2026-12-08-upload-cadence.md](2026-12-08-upload-cadence.md)

The issue names this a `v0.6.0` upgrade. The chat that started the work asked for a `v0.5.0` note. This change does not bump the version. The roadmap records it as shipped on main, not as a release.

## What is measured

Channel DNA copies numbers the teardown already computed. It adds no threshold, no network read, and no model call.

| Slot | Source | Shown when |
|---|---|---|
| Strongest title pattern | The first repeated title frame, already sorted by how many titles share it | `titleForms.frames` has at least one frame |
| Typical video length | The length distribution already stored: most videos sit between `q25` and `q75` | `length.distribution` exists |
| Breakout video | When the usual level was measured, the first video in `usualLevel.videos` (highest ratio). Otherwise the first video in `mostViewed` | That video exists |
| Upload cadence | `cadence.medianGapDays`, worded with the same bands as the HTML cadence figure | `cadence.measured` and `medianGapDays` is a number |
| Views drop | The existing views-drop note | `viewsDropNote` returns a note |

The issue calls the first slot "Strongest title formula" and the Vietnamese "Công thức tiêu đề thắng". Printed English avoids the banned word "formula". English says "Strongest title pattern". Vietnamese says "Mẫu tiêu đề lặp lại nhiều nhất". The other issue labels stay: "Sweet-spot video length" / "Độ dài vàng", "Upload cadence" / "Nhịp đăng", and "Views drop to note" / "Điểm nghẽn / tụt view cần lưu ý".

A ratio on the breakout video is an estimate. English prints `N.N× the usual level` and `Our estimate, not YouTube's numbers.` Vietnamese prints `N.N× mức thường ngày` and `Ước tính của Unbox, không phải số của YouTube`. The English HTML card carries that sentence, and the PNG is drawn from the card, so the image keeps the label. When the card carries it, the later English estimate line is left out, and the English sheet still prints the sentence once. When the usual level was not measured, the slot names the most-viewed video and its views, with no ratio. An ultra channel (1 or 2 long-form videos) uses that most-viewed line.

A missing slot is left out. The card does not print "Not measured" for a slot. When every slot is missing, the card is omitted.

The views-drop slot uses the existing note. It does not invent another bottleneck. The share that triggers the note stays provisional on the stored views-drop rule. The printed sentence does not add "provisional".

Correlation, not cause. The card does not predict views.

## Where it appears

- Markdown: `## Channel DNA` immediately after the header lines (title, confidence, source, median length) and before `## Most viewed`.
- HTML and the Chrome extension: a `<details open>` card at the top of each language sheet, before the meta line. The extension uses the same HTML.
- Chat summary and MCP `break_down_channel`: the same English lines after the headline. The chat summary stays English when `--lang vi` is set.
- JSON: `channelDna` on the teardown, with only the slots that exist.

## HTML controls

The report stays one self-contained file. Copy, download, and share make no network call and load no font or image.

The language toggle stays CSS radios. One inline script reads the checked language and acts on that language's card.

- **Copy summary** copies the visible language's plain-text summary. If `navigator.clipboard.writeText` is missing or rejects, the script copies from a temporary textarea. The button briefly says Copied.
- **Download card image** draws a PNG 1200 pixels wide, at least 630 pixels tall, and taller when the wrapped lines need it. The system font is used. No external font. The download link is placed in the page, and the object URL is revoked after the click.
- **Share to X** opens `https://twitter.com/intent/tweet` with the summary as `text` and the channel page as `url`, both URL-encoded.
- **Share to Facebook** opens `https://www.facebook.com/sharer/sharer.php` with the channel page as `u` and the summary as `quote`, both URL-encoded.
- **Share to LinkedIn** opens `https://www.linkedin.com/sharing/share-offsite/` with the channel page as `url`, URL-encoded. LinkedIn's share intent takes a URL. The summary stays on the Copy button.
- Share links use `target="_blank"` and `rel="noopener noreferrer"`.
- When the channel has no YouTube page URL, the share links are left out. Copy and download stay.

Content-Security-Policy becomes `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'`. The extension report frame allows scripts, downloads, and popups so those controls work inside the panel. The frame still does not allow same-origin access to the panel.

The existing `share` card is unchanged. It still hides performance numbers. The Channel DNA image is a separate card the issue asked for, and it shows the same slots as the on-page card.

## Quiet cases

- No repeated title frame: the title slot is absent.
- No known length: the length slot is absent.
- No video with views: the breakout slot is absent.
- Fewer than 10 dated long-form videos: the cadence slot is absent.
- Newest videos are not markedly below the top hit: the views-drop slot is absent.
- A 3-video early channel can show length and a breakout line, and it omits cadence when cadence was not measured.

## Misleading results this must not produce

- A ratio when the usual level was not measured.
- A views-drop line when the existing note is quiet.
- A title pattern the title-forms rules did not already report.
- A share link that leaves a title or summary unencoded.
- A claim that a pattern causes views.
