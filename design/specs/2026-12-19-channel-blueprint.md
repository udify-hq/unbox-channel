# Spec: Build Your Channel Blueprint

- Issue: [#213](https://github.com/udify-hq/unbox-channel/issues/213). The maintainer comment on 2026-12-19 sets the boundary with #210: this issue is channel-wide launch strategy only.
- PRD: [R7](../../docs/PRD.md), [R8](../../docs/PRD.md). The maintainer asked for this work by name on 2026-12-19. Channel-wide strategy, left out of the #210 amendment, is added here.
- Status: written for this issue. The maintainer asked for the full implementation in chat. Spec approval stays the maintainer's chat approval of the pull request head SHA.

## Names

- English: **Build Your Channel Blueprint**
- Vietnamese: **Dựng bản thiết kế kênh A→Z**
- The copy button is `Copy A-to-Z Channel Blueprint Prompt` / `Sao chép prompt bản thiết kế kênh A→Z`.

The printed report does not use the banned words in CONTRIBUTING, including `clone` and `formula`. The issue's "topic formula" and "title formulas" are printed as topic pillars and title patterns.

## What #213 asks

After a channel breakdown, the report adds one channel-wide launch plan. Every line uses a signal the teardown or the breakdown already measured. A missing signal is left out. No number, topic, or viewer gap is invented.

Tab 1 stays the Next Video Blueprint from #210: draft titles and the four per-video production prompts. Tab 2 does not repeat those draft titles or those four prompts. Tab 2 holds positioning, the reusable production system, the first launch sequence, and one channel setup prompt.

`channel` does not run a breakdown, so it does not gain this section.

## What the blueprint contains

1. **Positioning and edge.** The core niche is the measured topic groups, each with its video count. The format line is the strongest repeated title pattern, when one was measured. Measured DNA is the Channel DNA lines that exist. The edge names viewer friction, unanswered questions, and video requests when Viewer insights measured them, each with its comment count. When comments were not measured, or no recurring viewer item exists, one fallback sentence says so and names no gap.

2. **Production system.** Seven parts, each omitted when its measure is absent:
   - Topic pillars: the measured topic groups.
   - Title patterns: the strongest repeated frame, with its placeholders and its count.
   - Opening: a mark that is more common in the top openings than the bottom openings (#209), with "seen in N of M". No transcript quote.
   - Target length: the 25th to 75th percentile, as a clock.
   - Thumbnail rules: median brightness, median contrast, large-text share, and the most common hue, only when thumbnails were measured.
   - Visual direction: breakdown lines whose id starts with `visual-`, and a median picture-change pace when one was measured. Pace stays labelled as estimated from preview frames.
   - Upload cadence: the measured median gap and the cadence wording already used by Channel DNA.

3. **First launch sequence.** At most 10 slots. A slot is a topic or an angle, never a public title copied from the channel. Order:
   - each next-video idea, in idea order;
   - each remaining topic group;
   - each viewer request, then each viewer question, then each friction item, skipping a label already used.
   Each slot prints why it is there, with the count that put it there. A small channel prints fewer than 10 slots when fewer measured sources exist. It does not invent a slot to reach 10.

4. **One prompt.** The prompt asks for channel positioning, original naming and branding ideas, a launch calendar taken from the printed sequence, title templates from the measured pattern, 30-second opening rules, thumbnail rules, and visual style. It includes only measures that exist. It tells the model not to predict views. It does not include the four per-video prompts from #210.

## Surfaces

- Breakdown Markdown prints `## Build Your Channel Blueprint` after the Next Video Blueprint. Markdown and JSON stay English.
- The breakdown JSON gains `channelBlueprint`.
- The HTML third column keeps the Next Video Blueprint heading. Inside the same `<details open>`, Tab 1 is Next Video Blueprint and Tab 2 is Build Your Channel Blueprint / Dựng bản thiết kế kênh A→Z. The copy control uses the same clipboard path as Channel DNA, including the text-area fallback and the short `Copied` / `Đã sao chép` label.
- The chat summary, which MCP `break_down_channel` returns, includes the same English Markdown.
- The extension uses the same HTML, with `surface: "extension"`.
- Small and new channels (#206) use the same rules. A part that was not measured is left out.

When a breakdown has no measured channel fact for this plan, Tab 2 is left out.

## What this must not produce

- A per-video draft title or a per-video production prompt. Those stay on Tab 1.
- A topic, length, cadence, thumbnail number, pace, or viewer gap that was not measured.
- A launch slot that copies a public title.
- A transcript quote offered as an opening line to reuse.
- The banned words in CONTRIBUTING, including `clone` and `formula`.
- A version bump, a real channel in a fixture, or a live YouTube read.
- The name Udify in the Chrome extension.

## Files

| File | Role |
| --- | --- |
| `src/signals/channel-blueprint.ts` | Builds the structured plan, the Markdown, and the prompt |
| `src/breakdown-run.ts` | Builds the plan after the next-video blueprint and stores it on the JSON |
| `src/signals/breakdown.ts` | JSON field |
| `src/report/html.ts`, `src/report/chat.ts` | Tab 2, copy control, chat summary |
| `src/explain.ts` | New signal entry |
| `docs/PRD.md`, `README.md`, `docs/readme/README.vi.md`, `ROADMAP.md`, `docs/reference.md` | The new section |
| `test/channel-blueprint.test.ts` | Fictional fixtures |

## Tests

The plan is [design/plans/2026-12-19-channel-blueprint.md](../plans/2026-12-19-channel-blueprint.md). Each step is a test on a fictional fixture, written before the code. No test contacts YouTube.
