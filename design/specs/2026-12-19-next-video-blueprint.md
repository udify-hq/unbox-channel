# Spec: Next Video Blueprint and Video Production Prompt Pack

- Issue: [#210](https://github.com/udify-hq/unbox-channel/issues/210). The maintainer comment on 2026-12-19 sets the boundary with #213: this issue is per-video execution only.
- PRD: [R7](../../docs/PRD.md), [R8](../../docs/PRD.md). The maintainer asked for this work by name on 2026-12-19. R7 and the non-goal "Writing titles, scripts or thumbnails for the creator" are amended in the same pull request: each next-video idea may carry 3 draft titles and a production prompt pack for the creator's own next video. A draft is not a prediction of views, and it is not a copy of a reference title or script.
- Status: written for implementation in this run. The maintainer's chat request is the approval to implement.

## What #210 asks

Every idea already chosen by `buildNextVideoIdeas` becomes one Next Video Blueprint. The blueprint uses only signals the teardown and the breakdown already measured. A missing signal is left out. No number is invented.

This issue does not add a channel-wide strategy, a 10-video launch roadmap, or a Channel Setup Prompt. Those stay for #213. The HTML and the extension leave a tab row with Tab 1 only, so #213 can add Tab 2 beside it.

## What one blueprint contains

For each idea, in the idea's order, at most 3:

1. The idea's existing direction and supporting lines.
2. Three draft titles, each with a Copy control in HTML and the extension. A short note names the measured title pattern or title trait used, with its count. A draft title is not equal to any public title already on the channel.
3. A 30-second opening direction. When the opening-hook comparison (#209) measured a mark that is more common in the top group than the bottom group, the direction names that mark and its count, "seen in N of M". When that comparison is absent, the opening direction is left out. The direction does not quote a transcript.
4. A target length, when the length distribution exists: the clock of the 25th and 75th percentile, the same range Channel DNA already calls the sweet spot. When that distribution is absent, the target length is left out.
5. Four production prompts, each with a Copy control:
   - Title variations: ask for 10 more titles that follow the measured title pattern and this idea's subject.
   - Script and 30-second hook: target length when measured, the winning opening mark when measured, and viewer questions or requests from Viewer insights (#215) when those items exist.
   - Thumbnail concept for this video: median brightness, median contrast, large-text share, and the most common hue, each only when thumbnails were measured. Framing is included only when a visual framing line was measured.
   - Visual style and scene / B-roll for this video: footage, framing, and colour lines already on the breakdown, and a median picture-change pace when at least one selected video has a measured pace. Pace stays labelled as estimated from preview frames.

One top control, `Copy Video Production Prompt`, copies every prompt of every blueprint. Vietnamese: `Sao chép prompt sản xuất video`. After a copy, the control reads `Copied` / `Đã sao chép` for a short time. If the clipboard API is missing or rejects, the page falls back to a temporary text area, the same way Channel DNA already copies.

## Draft titles

The subject is taken from the idea, never from a full public title:

- A topic idea uses that topic group's keywords, joined with spaces.
- A viewer-question idea uses the question label.
- Any other idea uses the first topic group's keywords when a group exists. Otherwise it uses `this topic`.

When a repeated title frame exists, draft 1 fills the frame slots with that subject. `[number]` becomes `3`. `[name]`, `[…]`, and `[-ing word]` become the subject. Draft 2 is `Why ${subject}?` unless draft 1 is already a question, in which case draft 2 is `${subject}: what to check first`. Draft 3 is `${subject}: the first check`, unless that string equals draft 1 or draft 2, in which case it is `3 checks for ${subject}`.

When no frame exists, draft 1 applies the strongest measured title trait the idea already points at, or the channel's most seen listed trait: a question mark, a leading number, the word `you`, brackets, or a colon. If no trait was measured, draft 1 is the subject itself.

A draft that matches a public title, ignoring case, is replaced by `A closer look at ${subject}` and then `A closer look at ${subject} (${n})` until it is distinct. The three drafts stay distinct from each other.

The pattern note:

- With a frame: `Uses the title pattern seen in N of M titles: PATTERN`.
- With a trait and no frame: `Uses the title trait seen in N of M titles: LABEL`.
- With neither: `No repeated title pattern was measured. The drafts use this idea's subject.`

The printed note does not use the word "formula".

## Surfaces

- Breakdown Markdown prints `## Next Video Blueprint` after `## Next video ideas`. Markdown and JSON stay English. The prompts are printed in full so they can be copied.
- The breakdown JSON gains `nextVideoBlueprint`. The rest of each transcript is not stored.
- The HTML third column heading becomes `Next Video Blueprint` / `Bản thiết kế video tiếp theo`. The block is `<details open>`. Tab 1 is labelled the same way. No Tab 2 is rendered.
- The chat summary, which MCP `break_down_channel` returns, includes the same English blueprint Markdown.
- The extension uses the same HTML, with `surface: "extension"`.
- `channel` does not compute next video ideas, so it does not gain a blueprint.

Small and new channels (#206) use the same rules. Ultra channels still receive ideas, so they receive blueprints from whatever was measured.

When there is no idea, the existing empty sentence stays and no draft title is printed.

## What this must not produce

- A channel roadmap, a channel setup prompt, or a second tab.
- A brightness, contrast, length, pace, or hook count that was not measured.
- A draft title that copies a public title on the channel.
- A transcript quote offered as an opening line to reuse.
- The banned words in CONTRIBUTING, including `formula`.
- A version bump, a real channel in a fixture, or a live YouTube read.

## Files

| File | Role |
| --- | --- |
| `src/signals/next-video-blueprint.ts` | Builds the structured blueprint and the Markdown |
| `src/breakdown-run.ts` | Builds the blueprint after the ideas and stores it on the breakdown JSON |
| `src/signals/breakdown.ts` | JSON field |
| `src/report/html.ts`, `src/report/wording.ts`, `src/report/chat.ts` | HTML, Vietnamese, chat summary, copy controls |
| `src/explain.ts` | New signal entry |
| `docs/PRD.md`, `README.md`, `docs/readme/README.vi.md`, `ROADMAP.md`, `docs/reference.md` | The amended R7 wording |
| `test/next-video-blueprint.test.ts` | Fictional fixtures |

## Tests

The plan is [design/plans/2026-12-19-next-video-blueprint.md](../plans/2026-12-19-next-video-blueprint.md). Each step is a test on a fictional fixture, written before the code. No test contacts YouTube.
