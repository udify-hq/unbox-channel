# Spec: HTML report, summary screen, evidence, Not measured, share card

> **Note, 2026-12-16 (#152).** The maintainer dropped every numeric limit on a quote or an excerpt: the transcript limits (25 words, 5 per video, 10% of the transcript, consecutive sections), the R10 limit of 10 consecutive words, the limit of 2 excerpts, and the limit of 10 consecutive words on a description excerpt. A quote is one whole sentence. For a transcript, that is the sentence containing the hook or the section's opening line. For a comment or a description, that is the sentence that carries the theme. There is no model and no number. A transcript quote is never a full script, carries its timestamp and video, and is never offered as a line to reuse. Only a Keep line carries a transcript quote. A comment shows no author name. An @handle or a URL to a user's channel inside the comment is shown as "@…". A theme name is still 1 to 10 words. The text below is the record of the earlier decision and is not rewritten. See [design/specs/2026-12-16-evidence-quotes.md](2026-12-16-evidence-quotes.md).


- Issues: #33 (summary screen, evidence in one click, how to unlock), #34 (share card and HTML export)
- PRD: R8 (first screen, evidence in one click, how to unlock, share card, report order, several channels), G8, G9, principles 4–8, section 11, section 13 (risk: a shared report becomes a verdict)
- Uses: [outperformer label](2026-12-07-outperformer-label.md), [top vs rest and length](2026-12-07-top-vs-rest-and-length.md), [title forms](2026-12-07-title-forms.md), [thumbnail patterns](2026-12-07-thumbnail-patterns.md), [topic groups](2026-12-07-topic-groups.md), [inflection point](2026-12-07-inflection-point.md); later R3 (#11), R4 (#12), R7 (#38), R9 (#35) when they land
- Not in this spec: the chat summary inside agents (#41), the default command, first-run check and opening the report by itself (#32), the quote cap (#28)
- Layout reference: the sample report in `.github/assets/report.png` (fictional channel), reviewed in the project chat
- Status: approved by the maintainer on 2026-12-07 (#49)

## Shape of the work

Two steps, both pure:

1. `buildReport(results) → Report`: takes the computed parts (teardown, signals, and later breakdown results) and decides every line, number and order of the report. No rendering, no network, no clock. This is where all the rules below live, and what the tests check.
2. Renderers: `renderHtml(report)`, `renderMarkdown(report)` (the existing Markdown grows into this), and later `renderChat(report)` (#41) and `renderCard(report, opts)`. A renderer only lays out; it never computes or rewords a number.

So the HTML report, the Markdown, the chat summary and the share card always say the same thing.

## 1. First screen (summary)

In order, as in the sample:

### Header line

"Unbox channel breakdown · {channel title} · {N} long-form videos · read {date}". With several channels, one line per channel.

### Headline

One sentence chosen by code from fixed templates. The **first** template whose condition holds is used. Templates fill in only numbers, counts and code-made labels (trait phrases, group keywords, frame patterns), never agent text.

| # | Condition | Template |
|---|---|---|
| H1 | 2+ channels and a pattern seen in at least 2 of them | "{n} of {m} channels share this: {pattern phrase}" |
| H2 | Inflection found | "This channel's usual level rose about {rise}× around {where} and stayed there (provisional)" |
| H3 | A top-vs-rest trait reported (lowest p first, then largest difference) | "{a} of the {b} videos furthest above this channel's usual level {trait phrase}, vs {c} of {d} others (provisional)" |
| H4 | A Keep line with recurrence high (R3, once it exists) | "{keep phrase}, in {n} of {m} videos read · recurrence high (provisional)" |
| H5 | A title frame in at least 30% of titles | "{n} of {m} titles share one title frame: {pattern}" |
| H6 | Usual level measured | "No clear pattern yet: {m} long-form videos, {k} at 3.0× or more (provisional)" |
| H7 | Otherwise | "No clear pattern: {reason of the first Not measured}" |

Every template that rests on the usual level (H2, H3, H6) is printed with a fixed line under the headline: "Unbox estimate · not YouTube data". Every template that rests on a provisional threshold (the 3× label, a recurrence level, the inflection rule, the top-vs-rest rule) ends with "(provisional)". The wording test (test 3) checks both for every template.

Each trait, group and frame module provides its **trait phrase** in fixed words ("have a number in the title", "are in the group 'radio · crystal'", "use large text on the thumbnail (estimated)"). The template list and the phrases live in `src/report/headline.ts`; a test runs every template with every phrase and checks for banned words (CONTRIBUTING rule 3) and that numbers come only from the report data.

### Lead paragraph

Two or three sentences assembled from fixed parts: cadence ("Weekly uploads since {first upload}"), then the top Keep line, then the top Change line, each with its count. When a part is missing, its sentence is left out. No free text.

### Key figures (up to 4)

| Figure | Big text | Small text | Not measured when |
|---|---|---|---|
| Cadence | "Weekly", "2–3 a week", "Every 2 weeks", "Monthly", or "Every {d} days" from the median gap | "{weekday}s, {k} of {n} gaps are {d} days" | under 10 dated videos |
| Usual level | "~6,000" (median of the usual levels of the 10 newest measured videos, 2 significant digits) | "usual level, {trend}" where trend is "flat across the history" or "rose around upload {p}" | usual level not measured |
| Highest ratio | "5.2×" | "highest ratio: {title}" and "outperformer (provisional)" when ≥ 3.0× | usual level not measured |
| Transcripts read | "9 of 10" | "transcripts read for the breakdown" | before R2; then "0 of 10" with reasons |

The usual level and highest ratio figures carry "Unbox estimate · not YouTube data" (in the figure's small text or a footnote mark that resolves on the same screen).

### Inflection block

When found, it sits right under the headline (PRD section 14 item 18): the sentence and up to 3 before/after lines from the inflection spec. Otherwise one line, "No clear inflection".

### Timeline

Inline SVG, no script. Views of each long-form video:

- x: upload date when at least 80% of the plotted videos have one; otherwise upload order ("upload 1 … 60"), stated on the axis.
- y: views; linear, or log when the highest views are over 10× the median usual level (axis says "log scale").
- Filled dot: has a ratio. Hollow dot: no ratio (legend: "hollow: no ratio"). Line: usual level.
- Outperformers (provisional): highlighted, and up to 5 labelled "{ratio}× {title, cut at 40 characters}". Legend: "highlighted: 3.0× or more, provisional".
- Inflection: a vertical marker "inflection (provisional)".
- A "Data" disclosure under the chart lists the same points as a table, for screen readers and for checking.
- Caption: "Unbox estimate · not YouTube data".

### Keep, Change, Do this next

Three columns, up to 3 lines each.

- **Keep:** R3 Keep lines when a breakdown ran, sorted by recurrence level (high, medium, low), then count. Before R3 lands, or for the channel teardown alone: reported top-vs-rest traits, each "more common among top videos (provisional)". Each line: the phrase, the dot bar (filled dots = N, all dots = M, capped at 20 dots), "N of M", and the recurrence level when it has one ("· high, provisional").
- **Change:** R3 Change lines sorted by evidence level ("official example" first, then "creators' reports", then "inference only"), then count. Before R3: the title frame when in at least 30% of titles, and the thumbnail family when in at least 50%. Each with "N of M".
- **Do this next:** Unbox commands only, chosen by this fixed priority, first 3 that apply:
  1. A Not measured part with an unlock action the user can take now (for example "Set YOUTUBE_API_KEY to read exact dates" with the README link).
  2. `unbox diff --title "..."`: "Check your draft titles against this channel." (titles measured)
  3. `unbox video <id of the highest ratio>`: "Tear down the video furthest above the usual level." (a measured top video)
  4. `unbox <this channel> @… @…`: "Add 2–4 channels from your niche to see what the niche shares, not one channel." (one channel)
  5. `unbox <channels> --mine @yourchannel`: "Put your own channel next to these." (no `--mine`)

  The command text is code; the `"..."` stays literal. No title, topic, script or hook is ever written for the user.

With one channel, a note under the columns: "These are this channel's patterns, which may be its own style. Add 2–4 channels of the same niche to see what they share." With several, H1 leads and columns show patterns "seen in N of M channels" first.

## 2. Report order after the first screen

As PRD R8: Summary → Next video ideas (R7) → What to learn (Keep) → Change to stand apart → What not to copy → Evidence → Video teardown with Visual style (R6) → Title check (R5) → Not measured. Parts that this version does not compute yet are left out, not shown as Not measured; the footer lists "Not in this version yet: …" in one line so the reader knows.

The R1 parts (top and newest, views relative to the usual level, title forms, topic groups, length, thumbnails, top vs rest, inflection) sit under "Evidence" as their own sections, in that order.

## 3. Evidence in one click

Every line in the summary and in Keep / Change / What not to copy has an evidence id. In HTML, the line is a `<details>` element: clicking it opens its evidence in place, with no script. Evidence is:

- the videos, each with its title (to identify it), a link to the public video page `https://www.youtube.com/watch?v={id}`, its ratio when it has one, and "outperformer (provisional)" when labelled;
- timestamps, each a link to `https://www.youtube.com/watch?v={id}&t={seconds}s`;
- short quotes, only through the quote checker of #28, which enforces the cap of principle 8 for the whole report. Until #28 lands, no quote is shown.

Evidence never includes a thumbnail, a frame, a description longer than 10 consecutive words, or a comment longer than 10 consecutive words.

In Markdown, evidence follows each section as a list.

## 4. Not measured, and how to unlock it

Every Not measured carries a **reason code**. A registry in `src/report/unlock.ts` maps each code to its unlock action or to "Nothing for you to do". A test fails when any part returns a code missing from the registry.

| Reason code | Shown reason (example) | Unlock |
|---|---|---|
| `no-dates` | no video has a known date | "Set `YOUTUBE_API_KEY` (free) to read exact dates" + README link |
| `few-dated` | 6 dated videos, 10 needed for cadence | same |
| `too-recent` | 14 videos under 28 days old | "Run again after {date}, when {n} more videos pass 28 days" |
| `channel-small` | 19 eligible videos, 20 needed | "Nothing for you to do: the channel has too few videos for this" |
| `few-top` | 2 top videos, 3 needed | "Nothing for you to do" (and, with one channel, "add channels" is already in Do this next) |
| `no-transcript` | no captions for 3 of 10 videos | "Give a transcript file: `unbox video <id> --transcript file.srt`" |
| `captions-locked` | captions served only to a browser | "Install Chrome or Chromium; Unbox reads the transcript panel with it" |
| `could-not-fetch` | YouTube refused a request | "Try again later; Unbox does not retry after a refusal" |
| `few-thumbnails` | 7 thumbnails read, 10 needed | "Nothing for you to do" |
| `needs-agent` | what thumbnails show needs labels | "Run it from Claude Code or another agent with the Unbox skill" |
| `not-english` | titles are not in English | "Nothing for you to do yet: other languages come later" |
| `calibration` | a threshold is provisional | "Nothing for you to do: changes after calibration" |

The Not measured section is a few lines at the end: "{part}: {reason}. {unlock}".

## 5. The HTML file

- One self-contained file: inline CSS, inline SVG, **no script** and no external request (no web font, no CDN, no image). Content-Security-Policy meta: `default-src 'none'; style-src 'unsafe-inline'`.
- System font stack; light theme as in the sample. The page stays light when the system prefers dark. Evidence (English) and Bằng chứng (Vietnamese) are closed `<details>`. A print stylesheet opens every `<details>`.
- Every string from the snapshot (titles, channel name, keywords, agent labels) is HTML-escaped by one function; a test feeds a title containing `<script>` and `"><img src=x>` and checks the output.
- Links only to `https://www.youtube.com/watch?…` and the project README; all with `rel="noopener noreferrer"`.
- Footer, always: "Counts from public data. Views ÷ usual level is an Unbox estimate · not YouTube data. Labels marked provisional wait for calibration. Patterns are correlations, not causes. No view or revenue prediction."
- Where it goes: `<cache dir>/reports/<channel id>-<YYYY-MM-DD>.html`, with the report JSON next to it; the path is printed at the end of the run. It stays on the user's machine. `--html <file>` writes a copy to the given path only when the user asks (PRD R8). Opening it by itself is #32.
- Size target: under 1 MB for 5 channels of 500 videos.

## 6. Share card (#34)

`unbox share [--from <report.json>] [--angle "<one line>"] [--show-name] [--out <file.png>]`, and in the HTML report a "Share card" section showing the card (inline SVG) with the command to save it as PNG.

### What the card may contain

- Title: "What I learned from a channel in my niche" (several: "from 3 channels in my niche"). With `--show-name`: "… from {channel title}".
- Up to 3 Keep lines and up to 3 Change lines, the same phrases as the summary, each with its "N of M". Quotes are removed from card lines: a line that carries a quote in the report uses its quote-free phrase on the card.
- Top-vs-rest lines ("more common among top videos") are never on the card, because they rest on the outperformer grouping the card must not show. Keep lines on the card come only from R3 (counts over the videos read); before R3 lands, the card has no Keep column and says "Keep: run a breakdown first".
- "My angle: {the user's line}" when `--angle` is given (at most 120 characters, cut with "…"); otherwise no angle line.
- Footer, fixed: "Counts from public data · patterns, not causes · not a rating of any channel".
- A small "Made with Unbox" mark.

### What the card never contains

Views, ratios, usual level, "outperformer", inflection, rankings, comparisons of channels by success, thumbnails, preview frames, quotes, comment excerpts, the channel name or handle (unless `--show-name`), and any image not drawn by Unbox. These are enforced by `buildCard(report, opts)`, which takes only the fields allowed, not by the renderer.

### How it is drawn

`buildCard` returns lines; `renderCardSvg` lays them out at 1200×630 (deterministic word wrap from fixed font metrics); `renderCardPng` turns the SVG into PNG locally. A text version (plain lines, same content) is printed for pasting.

PNG rendering (decided 2026-12-07): `@resvg/resvg-wasm` with one bundled open-licence font (Inter, SIL OFL, listed in NOTICE), so the card looks the same on every machine and needs no network and no Chrome. Cost: `@resvg/resvg-wasm` 2.6.2 is 2.5 MB unpacked and licensed MPL-2.0 (file-level copyleft; using it unmodified as a dependency is fine for an Apache-2.0 package), plus one font weight of a few hundred KB. The alternative is to save SVG only and let the user convert it.

## Files

`src/report/build.ts`, `src/report/headline.ts`, `src/report/unlock.ts`, `src/report/html.ts`, `src/report/markdown.ts` (replaces `renderMarkdown` in `teardown.ts`), `src/report/timeline-svg.ts`, `src/report/card.ts`; CLI: `--html <file>`, `share`. `src/explain.ts` entry `report` (how the headline and summary lines are chosen).

## Tests (fictional fixtures)

1. **Headline order:** fixtures that meet H1 … H7 each get the expected template; a fixture meeting H2 and H3 gets H2.
2. **No clear pattern:** `flat-channel.json` gets H6; `small-channel.json` gets H7 with its reason.
3. **Wording:** every template × phrase is free of banned words; "(provisional)" appears with every outperformer, recurrence level and inflection mention; "Unbox estimate · not YouTube data" appears with every figure relative to the usual level.
4. **Do this next:** only commands from the list, never a title or topic; the unlock action comes first when there is one.
5. **Unlock registry:** every reason code used by a part is in the registry.
6. **Evidence:** every summary line has an evidence id that resolves to at least one video; timestamp links use `&t={s}s`.
7. **HTML safety:** no `<script`, no external `src`, no `data:image`, no `i.ytimg.com`; escaped hostile titles; CSP meta present.
8. **Share card limits:** for every fixture, the card text contains no "×", no "views", no "outperformer", no "usual level", no "top videos", no "above", no channel title or handle (default), and every number on it is inside an "N of M"; with `--show-name` the title appears; the footer is always there; the SVG has no `<image>`.
9. **Determinism:** same inputs, byte-identical HTML and SVG (the report date comes from the snapshot's `fetchedAt`, not the clock).

## Decisions

Decided by the maintainer on 2026-12-07:

1. Share card PNG: bundle `@resvg/resvg-wasm` and one OFL font.
2. Report location: the cache folder, with the path printed at the end of every run, so nothing appears in the user's project unless asked; `--html <file>` writes a copy elsewhere.
