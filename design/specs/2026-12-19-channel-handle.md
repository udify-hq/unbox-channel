# Spec: show @handle and link the channel name

- Issue: [#212](https://github.com/udify-hq/unbox-channel/issues/212)
- PRD: R1, R8, section 14 item 22
- Status: implemented with the issue. The maintainer asked for the full implementation in chat.

## What the report shows

A user-facing report names the channel. It does not print the raw `UC…` channel id as the name.

- When the snapshot has an `@handle`, the label is `{channel name} (@handle)`.
- When there is no handle, the label is the channel name.
- When the stored title is missing or is itself a channel id, the label is the `@handle`, or `YouTube channel` when there is no handle.

The label is a link:

- Markdown and the chat summary: `[label](https://www.youtube.com/@handle)`, or `[label](https://www.youtube.com/channel/UC…)` when there is no handle.
- HTML, including the Chrome extension report: the same URL, with `target="_blank"` and `rel="noopener noreferrer"`.

The fallback URL may contain the channel id. The visible label does not. A snapshot whose id is not a YouTube channel id, such as `local`, prints the name with no link unless the snapshot already has a YouTube URL.

A video-link read stores a handle only when that handle sits beside the owner channel id on the watch page. Another channel named on the same page is ignored.

## What stays internal

`channelId` stays on the snapshot, the breakdown JSON, the title-check JSON, cache paths and saved file names. A command error that rejects the same channel twice may still name the id.

## Where the handle comes from

- A snapshot file may store `channel.handle`. A `youtube.com/@handle` URL on that file also counts.
- A fetch by `@handle` stores that handle.
- A page already read for a video link or a legacy channel URL may give the handle.
- With `YOUTUBE_API_KEY`, `snippet.customUrl` is stored when it starts with `@`.
- A no-key fetch by channel id reads the feed only. If that read has no handle, the report uses the channel name and the channel URL.

## Title check

A saved breakdown stores `channelTitle` and, when known, `channelHandle`. The printed check uses those. An older breakdown with neither prints `this channel`.

## Tests

`test/channel-handle.test.ts` uses fictional channels, with and without a handle, in English and Vietnamese, for Markdown, HTML, the extension surface and the chat summary.
