# Spec: Viewer Insights, four groups from public comments

- Issue: [#215](https://github.com/udify-hq/unbox-channel/issues/215)
- PRD: R10, R7, R8
- Status: written for this issue. The maintainer asked for the full implementation in chat. Spec approval stays the maintainer's chat approval of the pull request head SHA.
- Builds on: [2026-12-19-small-channel-thresholds.md](2026-12-19-small-channel-thresholds.md), [2026-12-16-evidence-quotes.md](2026-12-16-evidence-quotes.md)

## What is measured

Public comments already on the snapshot. No author name is read. Code sorts each kept comment into at most one group, in this order: a video request, a question, friction, praise. A comment that matches none of those stays out of the four groups.

A group item is recurring when the same content word, or the same request or friction phrase, appears in at least 2 kept comments. The content word uses the same token rules as topic groups: `words()`, minus stopwords, generic words, digit-only tokens, and tokens shorter than 3 letters.

The four groups:

| Group | English heading | Vietnamese heading | A comment joins when |
|---|---|---|---|
| Questions | Top viewer questions | Khán giả đang hỏi gì nhiều nhất | It contains `?`, or it starts with a question word (`what`, `why`, `how`, `when`, `where`, `who`, `which`, `tại sao`, `thế nào`, `làm sao`) |
| Requests | Viewer video requests | Khán giả đang đòi làm chủ đề nào | It contains a request phrase: `can you cover`, `part 2`, `part two`, `make a video`, `please cover`, `follow up`, `follow-up`, `làm thêm`, `phần 2`, `làm video`, `làm tiếp` |
| Praise | What viewers love | Khán giả khen gì nhất | It contains a praise phrase that is not negated: `love`, `clear`, `easy to follow`, `well explained`, `helpful`, `great explanation`, `dễ hiểu`, `rõ ràng`, `hay quá`. A thanks such as `cảm ơn` is not praise of the video. |
| Friction | Friction, critiques and gaps | Khán giả chê / góp ý gì | It contains a friction phrase: `too fast`, `too slow`, `hard to hear`, `can't hear`, `cannot hear`, `audio`, `confusing`, `missing example`, `not enough detail`, `too quiet`, `not clear`, `isn't clear`, `is not clear`, `unclear`, `not helpful`, `isn't helpful`, `nhanh quá`, `chậm quá`, `khó nghe`, `không rõ`, `không dễ hiểu`, `thiếu ví dụ` |

A phrase matches on letter and number boundaries, so `part 2` does not match `part 2023`. A praise phrase preceded by a negation (`not`, `isn't`, `không`, and the same short list) does not join praise.

Each friction item stores a `gap` for a later blueprint: `audio`, `pacing`, `examples`, `depth`, `clarity`, or `other`. The gap comes from the phrase that matched. `too fast`, `too slow`, and `nhanh quá` / `chậm quá` are `pacing`. Hearing and `audio` are `audio`. `missing example` and `thiếu ví dụ` are `examples`. `not enough detail` is `depth`. `confusing`, `không rõ`, `not clear`, `isn't clear`, `is not clear`, `unclear`, and `không dễ hiểu` are `clarity`. Anything else is `other`.

The counts are measured. The section says comments are what some viewers wrote, not the audience. It does not predict views.

## Who is included

Viewer Insights do not wait for 20 eligible videos, and they do not wait for the usual level. A channel with 1 or 2 long-form videos, or 3 to 9, is included when comments were read. The confidence badge from the small-channel tiers stays as it is.

A live `channel` read takes the first comment page of every long-form video on the snapshot. A live breakdown and the extension keep the comment read they already do on the sampled videos. `--from` does not fetch. Shorts stay out.

## Quiet channels

- Every long-form video has comments turned off, and none has a kept list: `Not measured: comments are turned off.`
- No long-form video has a kept list, and comments are not all turned off: `Not measured: no comments were read.`
- Comments were read, and no group reaches 2 comments: `No recurring viewer question, request, praise, or critique showed up in the comments that were read.`
- A group with no recurring item is left out. The report does not invent a question, a request, a praise line, or a critique.

These cuts are new. They stay provisional until calibration. The stored `viewerInsights` object keeps `provisional: true`. The printed sentence does not add `provisional`.

## Excerpts

Each recurring item shows up to 2 sample excerpts. An excerpt is the sentence that carries the match, with the public title and the video id. No author name. An `@handle` or a URL to a user's channel inside the sentence is shown as `@…`. A watch URL stays.

Comment text stays in the local cache. The teardown JSON stores the excerpts and does not copy the comments arrays.

## Where it appears

**Markdown.** `## Viewer insights` replaces the printed `## Viewer comment themes` section, after top videos vs the rest and before Limits. The keyword comparison stays on the teardown JSON as `commentThemes`. The new object is `viewerInsights`.

**HTML.** English and Vietnamese. The section is one `<details open>` block per language, with `<h3>` group headings and `<ul>` items. The evidence dump does not repeat it. The extension surface uses the same renderer.

**Chat summary and MCP.** The chat summary prints the same English headings and the recurring labels, with no excerpt longer than the report already allows. `teardown_channel` returns `viewerInsights` on the channel JSON. `break_down_channel` returns the chat summary.

**Next video ideas.** When at least one recurring question exists, the first idea is a direction to answer that question. It does not copy a title, and it does not predict views. The idea points at the question item. This applies on an ultra-new channel too, and it still leaves at most 3 ideas.

## Wording

Plain sentences. No p-value, percentile, or Holm wording in this section. Correlation, never cause.

## What it must not do

- No fabricated insight on a quiet or comments-off channel.
- No author name, and no unredacted `@handle` or channel URL.
- No real comment text in a fixture file. Tests build fictional comments in memory.
- No version bump.

## Tests

`test/viewer-insights.test.ts` uses fictional channels and fictional comments in memory. It covers the four groups in English and Vietnamese, a 5-video channel, comments turned off, a quiet channel, `@handle` and channel-URL redaction, the next-video idea, Markdown, HTML, the chat summary, and the extension surface.
