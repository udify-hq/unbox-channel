# Extension panel: the same reads as the CLI, and the second-channel sentence

- Issue: [#160](https://github.com/udify-hq/unbox-channel/issues/160). No comments on the issue.
- PRD: [R12](../../docs/PRD.md), the Input and Reads paragraphs, as amended in this pull request. The second-channel sentence is the one the breakdown already prints (R12, and the one-command rule).
- Already on `main`: the side panel, the routed page fetcher, the page relay, and the refusal when `refs` already has two entries (`src/breakdown-run.ts`). A test in `test/extension-bars.test.ts` covers that refusal when the caller passes two refs.
- Not this spec: a new signal, a new threshold, a new label, a change to how a number is computed, `src/explain.ts`, `src/config.ts`, the HTML report, the CLI's hidden Chrome reader, the transcript tab reader, permissions, and a live YouTube run. No README, ROADMAP, or `docs/reference.md` change. No version bump.
- Status: proposed. No code in this pull request.

## What was seen

Found on 2026-12-16 while running the extension against mock YouTube pages (`main` at `28e13c7`). No real YouTube channel was read.

1. A panel breakdown requested the channel page, `feeds/videos.xml`, and thumbnails. It did not request the uploads playlist, `youtubei/v1/browse`, `youtubei/v1/next`, watch pages, storyboards, comments, or transcripts. The report said `Source: rss` and counted 3 long-form videos. The CLI on the same mock counted 25 long-form videos and read those other pages.
2. Two channel ids typed in the panel were answered with `Cannot read "…" as a channel.`, the sentence `parseChannelRef` throws. The sentence the PRD names was not printed: `The breakdown takes one channel. A second channel was given, and nothing was read.`

## Cause

`fetchChannel` treats any passed `fetcher` as a test stand-in (`src/ingest/youtube.ts`). With a stand-in, history, frames, comments, and the fetch cache stay off unless the caller sets those flags. The CLI passes no fetcher, so those reads stay on. The panel passes `fetcher: createRoutedFetch()` and does not set the flags, so a real panel run is treated as a test and stops at the feed. Thumbnails still appear because the panel passes its own image fetcher.

The second-channel sentence already runs when `refs` has two entries, and it runs before a page is read. The panel sends the whole typed field as one ref (`refs: [channel]`). `parseChannelRef` then rejects the string, and the length check never sees two refs.

## What to copy

Read for reference only, and do not push or comment there: [udify-hq/unslop-channel](https://github.com/udify-hq/unslop-channel), `extension/check-options.ts`, `extension/panel.ts`, `extension/paced-fetch.ts`, `extension/relay-fetch.ts`, `extension/page-relay.ts`, `extension/page-relay-core.ts`, `extension/channel-ref.ts`, and `src/ingest/youtube.ts`.

Unslop keeps the same stand-in rule: a passed fetcher means the extra reads are opt-in, so an old test stub is not asked for pages it does not know. The panel is not a stub. `channelFetchOptions` passes the production fetcher (`pacedFetch`) and sets `history`, `frames`, `comments`, and `cache` to true on `FetchOptions`, plus an image fetcher that reads only YouTube's image hosts and sends no cookies. That is how a production fetch is told apart from a test fetcher. This issue copies that opt-in. It does not change the stand-in rule, and it does not edit `src/ingest/youtube.ts`.

Unbox already has `BreakdownRunInput.cache`. That field means the transcript cache and the frame cache (`src/breakdown-run.ts`). The panel already sets it, and `snapshotBreakdownInput` sets it to false. It is not `FetchOptions.cache`. The opt-in uses a new optional field, `fetchCache`, which is the only value forwarded to `fetchChannel`'s `cache`. The existing `cache` field is not forwarded.

Unslop's `channel-ref.ts` takes one candidate from a page path. Unbox's panel also lets the creator type a channel. The CLI already receives each typed channel as its own argument. The panel will split the typed field on whitespace into that same list. Two entries then hit the sentence the run already prints. The page relay, the pace, and the image fetcher stay as they are.

## Behaviour

- A panel run passes the routed fetcher and sets `history: true`, `frames: true`, `comments: true`, and `fetchCache: true` on the `fetchChannel` call the breakdown already makes. `fetchCache` is forwarded as `fetchChannel`'s `cache`. The image fetcher stays the one the panel already passes. The panel's existing `cache` flag stays the transcript and frame cache, and is not that opt-in.
- `history`, `frames`, `comments`, and `fetchCache` are forwarded only when the caller sets them. A caller that passes a fetcher and omits those four is still a stand-in, including when it sets the existing `cache` field to true or to false. The CLI does not pass a fetcher and does not pass `fetchCache`, so a CLI run is unchanged. A run that sets `cache: false` does not, through this change, turn off the upload-history cache inside `fetchChannel`.
- With the flags set, the page fetcher is asked for the same public pages as the CLI's no-key breakdown: the channel page when the ref needs it, `https://www.youtube.com/feeds/videos.xml?channel_id=…`, the uploads playlist `https://www.youtube.com/playlist?list=UU…`, continuation POSTs to `/youtubei/v1/browse` and `/youtubei/v1/next` when a page asks for them, watch pages, storyboard sheets, and the first comment page. Thumbnails stay on the image fetcher. Once the uploads playlist is merged, the snapshot source is `public-pages`, not `rss`.
- Continuation POSTs still go through the page relay. Other requests stay direct, 500 ms apart, with no cookies and no retry. A refusal still stops the run with the sentence the breakdown already prints.
- Transcripts stay the background-tab reader. The page fetcher is not asked to download a transcript. For a selected video, the tab reader is still asked.
- The typed field is trimmed and split on whitespace. Empty pieces are dropped. One piece is one ref. A link with a query and no space stays one ref. Two or more pieces are passed as `refs`. The run then prints `The breakdown takes one channel. A second channel was given, and nothing was read.` and the page fetcher is not called. A channel taken from the open page is already one ref and is not split further.

## What this must not produce

- A change to `standIn = opts.fetcher !== undefined`, or a test stub that is suddenly asked for the uploads playlist, watch pages, frames, or comments.
- Forwarding the existing `cache` field into `fetchChannel`. That field stays the transcript cache and the frame cache.
- A second sentence for two channels. The PRD sentence is the one above.
- A split on commas, or a split of one URL into more than one ref.
- A new signal, a new threshold, or an edit to `src/explain.ts` or `src/config.ts`.
- The CLI's Chrome transcript reader used from the panel.
- A comment or a push on udify-hq/unslop-channel.
- The name "Udify" anywhere under `extension/`.

## Files the implementation will change

| File | Change |
|---|---|
| `extension/check-options.ts` | New. `panelFetchOptions` returns the routed fetcher, the panel image fetcher, and `history`, `frames`, `comments`, and `fetchCache` set to true. It does not set the existing `cache` field. |
| `extension/channel-ref.ts` | `panelChannelRefs` splits a typed field on whitespace. |
| `extension/panel.ts` | The submit path uses those two functions. It no longer sends the whole field as one ref, and it no longer passes a bare fetcher. The existing `cache: true` on the run stays. |
| `extension/run.ts` | Forwards `history`, `frames`, `comments`, and `fetchCache` when the caller set them. It does not forward `cache` to `fetchChannel`. |
| `src/breakdown-run.ts` | Adds optional `fetchCache`. Passes `history`, `frames`, `comments`, and `fetchCache` through to the existing `fetchChannel` call, and only when set. `fetchCache` is passed as that call's `cache`. The existing `cache` field is not passed. Omitted flags leave today's stand-in behaviour. This is a pass-through. It does not change a computation. |
| `test/extension-panel-read.test.ts` | The tests in the plan. New file. |
| `docs/PRD.md` | Already updated in this pull request, under R12 Input and Reads. |

`src/ingest/youtube.ts`, `src/explain.ts`, `src/config.ts`, `src/report/*`, and the relay and pace files stay as they are.

## Tests written first

On fictional fixtures only. No network. The plan names each test, the fixture, and the file. The panel-options test and the two-ref test are written so they fail before the code. The stand-in test is the case that must stay quiet.

## Decisions closed

1. The stand-in rule stays. The panel opts in, as unslop's `channelFetchOptions` does. `src/ingest/youtube.ts` is not edited.
2. The four flags are `history`, `frames`, `comments`, and `fetchCache`, all true for the panel. `fetchCache` is a new field. It is `FetchOptions.cache`. It is not the existing `cache` field, which stays the transcript cache and the frame cache. Unbox has no `about` flag, so none is added.
3. The typed field splits on whitespace only. Two or more pieces use the sentence the run already prints, and nothing is read.
4. Transcripts stay the tab reader. `src/explain.ts` and `src/config.ts` are not touched.
