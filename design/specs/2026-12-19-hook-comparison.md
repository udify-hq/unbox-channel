# Spec: Top vs bottom opening hooks

- Issue: [#209](https://github.com/udify-hq/unbox-channel/issues/209)
- PRD: R3, R4, R8, principle 8
- Status: written for this issue. The maintainer asked for the full implementation in chat. Spec approval stays the maintainer's chat approval of the pull request head SHA.
- Builds on: [2026-12-09-video-teardown.md](2026-12-09-video-teardown.md), [2026-12-19-small-channel-thresholds.md](2026-12-19-small-channel-thresholds.md), [2026-12-19-channel-dna.md](2026-12-19-channel-dna.md)

The issue names this a `v0.6.0` upgrade. The chat that started the work asked for a `v0.5.0` note. This change does not bump the version. The roadmap records it as shipped on main, not as a release.

## What is measured

The comparison uses readable transcripts already on the snapshot, or transcripts the breakdown walk just read and attached in memory. It adds no network read and no model call. A transcript stays in the local cache. The report stores only the opening sentences it prints, not the rest of the transcript.

A video is in the pool when it is long-form, it has a public view count, and its transcript is usable (the existing 20-word check). The opening is the first 30 seconds, the same window the video teardown uses: a segment counts when its start is a finite number strictly below 30, and the whole segment counts. With no such segment, and with a known duration, the opening is the words whose index share is below 30 divided by the duration. That video's line says `Estimated from word count.` / `Ước tính từ số từ.` With no timestamps and no duration, that video is left out of the pool.

Videos are ranked highest first. When the usual level was measured and at least two pool videos have a ratio, the rank is that ratio, then views, then video id. Otherwise the rank is views, then video id.

| Readable openings | Groups |
|---|---|
| 6 or more | Top 3 and Bottom 3 |
| 2 to 5 | `floor(n / 2)` on each side, so the groups do not overlap and the middle video is left out when the count is odd |
| fewer than 2 | the section is omitted |

The heading uses the actual counts: `Top 3 vs Bottom 3`, `Top 2 vs Bottom 2`, `Top 1 vs Bottom 1`. Vietnamese: `Top 3 so với 3 video thấp nhất`, and the same shape for the other counts.

Each video shows its public title, its views, and, when that video has a usual-level ratio, the ratio. A ratio is an estimate. English prints `Our estimate, not YouTube's numbers.` once in the section. Vietnamese prints `Ước tính của Unbox, không phải số của YouTube.` The English HTML sheet still prints the estimate sentence once: when the Channel DNA card already carries it, this section does not repeat it.

## Opening quote

The printed opening is the first 2 or 3 sentences of that 30-second window, from `sentences()`. Caption marks such as `[music]` and clock stamps such as `0:12` or `[00:01]` are removed. A sentence longer than 40 words keeps its first 40 words and ends with `…`. The quote is evidence of how the video opens. It is not a full script and not a line to reuse. The structured result keeps the start second when a read timestamp exists, so a later blueprint can point at the same opening. The printed sentence does not show a raw transcript timestamp.

Principle 8, as amended on 2026-12-19, keeps a general transcript quote to one whole sentence with its timestamp. The Opening hooks comparison may quote the first 2 or 3 opening sentences of the first 30 seconds, without a raw transcript timestamp. It still never prints a full script.

## Structural callout

Each opening is checked for these marks, from the opening text only:

| Mark | Counted when |
|---|---|
| Question | a sentence in the opening ends with `?` |
| Greeting | the first sentence starts with a greeting (`hey`, `hi`, `hello`, `welcome`, `what's up`, `good morning`, `xin chào`, `chào các bạn`, `chào mừng`) |
| Channel intro | the opening contains `welcome to`, `my name is`, `in this video`, `today we`, `hôm nay`, or `trong video này` |
| Throat-clearing | the opening contains `um`, `uh`, `okay so`, `alright so`, `so yeah`, or `ừm` as a word or phrase |
| Promise | the opening contains `you'll`, `you will`, `by the end`, `i'm going to show`, `i will show`, or `bạn sẽ` |
| Stakes | the opening contains `if you`, `the problem`, `you're losing`, `nếu bạn`, or `vấn đề` |

The callout names a mark only when the top count and the bottom count differ. Each named mark is `seen in N of M` for that group. When no mark differs, the callout says the openings that were read do not show a clear difference on these checks. The callout does not say a mark causes views.

The structured result stores, for each video, the marks that matched, and for each group the count of each mark. Later work (#210, #213) can read those marks without parsing the printed sentence.

## Where it appears

- Teardown JSON: `hookComparison`, with the groups, quotes, marks, and callout. When the section is omitted, `measured` is false and the groups are empty.
- Breakdown JSON: the same `hookComparison` object. It does not store the rest of any transcript.
- Markdown: `## Opening hooks` after Channel DNA.
- HTML and the Chrome extension: a `<details open>` section after the three columns, English and Vietnamese, two columns side by side. The extension uses the same HTML.
- Chat summary and MCP `break_down_channel`: the same English section after Channel DNA. The chat summary stays English when `--lang vi` is set.
- `channel` shows the section only when the snapshot already has readable transcripts. A live `channel` read does not fetch transcripts.

The breakdown walk copies each readable transcript onto an in-memory snapshot before the teardown, so the report can quote the opening. That copy is not written back as a transcript file.

## Quiet cases

- Fewer than 2 videos with a measurable opening: the section is omitted. The report does not print an empty comparison.
- A video with no usable transcript is not in either group.
- A Short is not in either group.
- `channel` with no transcripts on the snapshot omits the section.

## Misleading results this must not produce

- A video in both the top group and the bottom group.
- A ratio when that video has no usual-level ratio.
- A callout that names a mark the opening text did not match.
- A quote that still contains a caption timestamp or a `[music]` mark.
- A claim that an opening causes views.
