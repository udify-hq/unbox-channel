# Extension: compare channels, my channel, one video

- Status: approved by the maintainer in the project chat on 2026-12-21.
- Issue: #253.
- From: the UX review of 0.5.3, approved by the maintainer in the project chat on 2026-12-21 (item 7).
- PRD: R12 (the extension asks the engine for reports it already computes), R1 (several channels, Opportunity Gaps), R9 (your channel next to the reference), R4 (video teardown). The extension computes no number of its own. R12 today names "the one-channel report"; this spec widens the panel to these three existing reports, which is a requirement change for the maintainer to approve.
- Lands after "Extension panel: recent reports", which it reuses.

## What was seen

The report says "Add 2–4 channels of the same niche to see what they share", but the extension has no way to do it. `--mine` and the `video` command exist only on the CLI and the MCP server.

## Behaviour

**Compare channels.** In the done state, "Compare with another channel" / "So sánh với kênh khác" adds a second field. The panel runs the same `channel` teardown the CLI runs for 2 to 5 channels and shows the side-by-side summary ("seen in N of M channels") and Opportunity Gaps, in the panel and in See full report. A channel already in Recent reports reuses its stored snapshot when it is under 7 days old; otherwise it is read like a normal run, one channel at a time. The 5-channel limit and the repeated-channel error are the engine's.

**My channel.** Options gets "My channel" / "Kênh của tôi" (one @handle or link). When it is set, a breakdown run also reads that channel and passes its snapshot as `mine`. Amended 2026-12-21 (maintainer's decision in the project chat): the HTML report, from the CLI and from the extension, gains a "Your channel" / "Kênh của bạn" section drawn from the same `mine` numbers the Markdown already prints, with the same not-measured sentence below 5 long-form videos. It is not a score and does not predict views. PRD R9 is amended to match (it said the HTML report does not show this column). `breakdown --mine` on the CLI keeps taking a snapshot file. The read is said before it happens ("Also reading your channel @…"). Leaving the field empty keeps today's run.

**One video.** When the open tab is a watch page, the panel offers "Break down this video" / "Phân tích video này" next to the channel button. It runs the engine's `video` teardown (hook, structure, pace, visual style) with the extension's own transcript reader and shows its result. No beats file is passed, so structure stays what the engine says without one.

## Tests (fictional pages)

- Two fictional channels: the panel shows the "seen in N of M" summary and the Opportunity Gaps section; the same channel twice shows the engine's error.
- With My channel set: the run reads both channels, the report has the Your channel column, and the panel's step list names the extra read. Empty: no extra read.
- On a fictional watch page: the video button appears, and the result has the hook and pace numbers of the CLI's `video --json` for the same input.

## Must not

- Read a channel or a video the creator did not name or open.
- Compute a number in the extension, or show a ranking of channels.
- Add a permission or a host.
