# Spec: What changed since last run

- Issue: [#218](https://github.com/udify-hq/unbox-channel/issues/218).
- PRD: section 14 item 15, changes since the last run. The maintainer asked for this work by name on 2026-12-19. Item 11, `watch`, stays a separate candidate: this run happens only when the user runs `channel`, `breakdown`, the extension, or MCP `teardown_channel`.
- Status: written for this issue. The maintainer asked for the full implementation in chat. Spec approval stays the maintainer's chat approval of the pull request head SHA.

## Names

- English: **What changed since [date]**
- Vietnamese: **Thay đổi từ lần chạy [ngày]**

The date is the UTC calendar day of the previous saved snapshot, as `YYYY-MM-DD`. The printed report does not use the banned words in CONTRIBUTING. It does not predict views, and it does not print a raw `UC…` channel id. A video is named by its public title.

## What #218 asks

When the same channel is run again, Unbox compares this run with the compact snapshot saved on the previous run and shows what changed. The first run on a channel saves the snapshot and prints no change section.

The comparison is local. It makes no network call. The CLI writes the snapshot in Unbox's cache folder. The Chrome extension writes the same compact text through the existing cache, which stores it in `chrome.storage.local` under `cache:snapshots:<channel id>`. MCP `teardown_channel` returns the structured diff when a prior snapshot exists, and it replaces the snapshot after the run. `teardown_channel` already matched `channel --json`; that stays true, including the new field.

`breakdown`, the default command, and the extension use the same snapshot, so a later breakdown of that channel sees the previous run.

## What the snapshot holds

One file per channel id. Compact fields only:

- `version`: 1
- `savedAt`: when this run saved the snapshot
- `medianViews`: the median public view count of long-form videos that have a view count. Absent when none do.
- `videos`: each long-form video's id, title, views when known, and publish time when known
- `outperformerIds`: video ids the teardown labelled outperformer
- `titleTraits`: the title-trait labels the teardown listed
- `titleFrames`: the repeated title-frame patterns the teardown listed
- `topics`: each topic group's keywords, joined with ` · `

No transcript, no comment, no thumbnail, and no raw page. A snapshot that cannot be read is treated as no previous run. The current run still saves a new snapshot.

## What counts as a change

Each line is computed from the two snapshots.

1. **New videos.** A long-form video id that is in this run and was not in the previous snapshot. The line prints the title and the current views when the view count is known. At most 10, newest first. When more exist, the line says how many more.
2. **Largest view gains.** A video present in both snapshots, with a view count both times, whose views rose. The largest gains come first, at most 5. The line prints the title, the previous views, the current views, and the gain. A video that is now an outperformer and was not last time is marked as a new breakout. A drop in views is not a gain.
3. **Median views.** Both snapshots have `medianViews`, the previous median is above 0, and the two medians differ. The line prints both medians and the change as a percent, one decimal, with up or down. The percent is `(current − previous) / previous × 100`. This is a comparison of two medians. It does not say why views moved.
4. **Title and topic patterns.** A title trait, a title frame, or a topic group that is listed now and was not listed last time is newly listed. One that was listed last time and is not listed now is no longer listed. The line names the pattern. It does not say the pattern caused views.

A missing measure adds no line of that kind. An empty group is left out.

## Quiet cases

- First run, or no readable previous snapshot: the section is absent. The run still saves the snapshot.
- Previous snapshot exists and none of the four kinds changed: the section is present and says only `No changes since [date].` / `Không có thay đổi từ lần chạy [ngày].` No empty list.
- Previous snapshot exists and at least one kind changed: the heading and only the groups that changed.

## Surfaces

- Channel Markdown, near the top, after the count lines.
- Channel JSON: `whatChanged` on a one-channel teardown when a previous snapshot exists. On a compare, each channel object carries its own `whatChanged` when that channel has a previous snapshot.
- HTML, including the extension report: `<details class="changed" open>` near the top, in English and Vietnamese.
- Breakdown Markdown and breakdown JSON, the same way, because the default command and the extension run a breakdown.
- MCP `teardown_channel` returns the same JSON as `channel --json`.

A compare of several channels checks each channel against its own previous snapshot.

## Misleading results this must not produce

- A first run that prints an empty change section.
- A view gain invented for a video with no view count on either run.
- A median percent when the previous median is missing or 0.
- A pattern called new because the wording changed while the stored label stayed the same. The stored labels are the ones the teardown already lists.
- A claim that a new video, a view gain, or a pattern caused the median to move.
