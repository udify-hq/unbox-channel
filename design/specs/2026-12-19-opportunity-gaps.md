# Spec: Opportunity Gaps

- Issue: [#211](https://github.com/udify-hq/unbox-channel/issues/211).
- PRD: [R1](../../docs/PRD.md) several channels side by side, and [R9](../../docs/PRD.md) the user's own channel next to peers. The maintainer asked for this work by name on 2026-12-19.
- Status: written for this issue. The maintainer asked for the full implementation in chat. Spec approval stays the maintainer's chat approval of the pull request head SHA.

## Names

- English: **Opportunity Gaps**
- Vietnamese: **Khoảng trống cơ hội**

The printed report does not use the banned words in CONTRIBUTING. It does not rank channels, predict views, or print a raw `UC…` channel id. A channel is named by its display name and `@handle` when the snapshot has one.

## What #211 asks

When `channel` compares 2 to 5 channels, the report adds one Opportunity Gaps table. Every row is computed from teardowns that already ran. A missing measure leaves that kind of row out. No topic, length, cadence, or title angle is invented.

The first channel in the run is the target. The other channels are peers. A creator who wants their own channel as the target puts that snapshot first. One channel is unchanged: no table, and the JSON stays a single teardown.

`breakdown` stays one channel. `--mine` stays the existing column. This table is the multi-channel `channel` report.

## What a row is

Each row has a kind, the peer it comes from, and the measured evidence. Kinds, in this order:

1. **Topic.** A topic group the peer already shows, and that group is high-performing on that peer: its median views against the peer's usual level are at least 1.0×, or at least one of its videos is an outperformer. The target has not covered it when no target long-form title contains every keyword of that group. The row names the keywords, the peer, and "seen in N of M" for the peer's long-form videos. When the median ratio exists, the row prints it with "Our estimate, not YouTube's numbers." A topic group with no ratio and no outperformer is not high-performing, so it is not a row. When the target's topics or titles cannot be read, topic rows stay out.

2. **Length.** The peer has at least one outperformer with a known length, and the target has a measured length distribution. The row prints the target's range most videos sit in, as a clock, and the median length of that peer's outperformers, as a clock. A row is added only when those two clocks differ. The sentence is a comparison of measured lengths. It does not say one length causes views.

3. **Cadence.** Both channels measured upload cadence, the peer has at least one outperformer, and the two cadence wordings differ (Daily, Weekly, and the other bands Channel DNA already uses). The row prints each median gap in days and that wording. Same wording, no row.

4. **Title angle.** The peer's top-versus-rest comparison reported a title trait or a title frame as more common among that peer's top videos. The target is absent or rare on that angle: a title trait seen in fewer than the listing minimum, or a title frame the target does not list. The row names the angle, the peer, and the peer's "seen in N of M" top videos. A trait the target already lists is not a gap.

A peer with no outperformer does not contribute length, cadence, or title-angle rows. Topic rows still need the high-performing rule above.

When two peers show the same uncovered topic keywords, each peer keeps its own row, because the counts belong to that peer.

## Quiet cases

- One channel: the section is absent.
- Two or more channels and no genuine row: Markdown and HTML print one sentence, `No opportunity gap was measured between these channels.` / `Không đo được khoảng trống cơ hội nào giữa các kênh này.` There is no table and no placeholder row.
- A kind whose measure is missing on the target or on every peer adds no row of that kind.

## Surfaces

- Markdown, after the side-by-side table and before each channel teardown. English.
- JSON of a multi-channel `channel --json` run, as `opportunityGaps`. MCP `teardown_channel` returns that same JSON.
- HTML: with two or more channels, one combined compare file is saved beside the existing one-channel HTML files. It holds English and Vietnamese. The Opportunity Gaps block is `<details open>`. `--lang` still chooses which block is checked. The one-channel HTML files stay one channel each.
- The extension breakdown is one channel, so it does not gain this table.

## Wording

Correlation, not cause. Counts stay "seen in N of M". Lengths print as a clock. No prediction of views or revenue.
