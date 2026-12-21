# When YouTube's public feed fails, list the channel from its public pages

- Issue: none. Found on 2026-12-21 while preparing the Chrome Web Store resubmission. The maintainer approved this approach in the project chat on 2026-12-21 and asked Claude to do it while Grok is out of usage.
- PRD: R12 (the extension works without an API key) and the no-key read in R1. No requirement changes.
- Not this spec: a new signal, a threshold, `src/explain.ts`, `src/config.ts`, the API-key path, permissions, a live run, a version bump.

## What was seen

On 2026-12-21 `https://www.youtube.com/feeds/videos.xml?channel_id=…` answered HTTP 503 for every channel tried, including a Google-owned control channel. The channel page and the uploads playlist page still answered 200. Others report the feed failing repeatedly in 2026. A no-key run (CLI or extension) then stops at once with `Reading the public channel feed failed with HTTP 503.` A store reviewer without an API key sees an extension that does nothing.

## Behaviour

- No key, and the feed answers with a status that is not 2xx: the run does not stop. It reads the channel's public page `https://www.youtube.com/channel/UC…` for the channel id, title and description, then the uploads playlist it already reads (`fetchUploadsCached`), newest first, with titles, lengths and rounded views.
- The uploads read happens in this case even when the caller left `history` unset (a stand-in fetcher). A caller that sets `history: false` gets the original feed error, as today.
- The feed gives exact dates for the newest 15. Without it no video starts with a date. Dates come, as today, from the watch pages the breakdown already reads for the sampled and candidate videos. No date is guessed.
- The snapshot source is `public-pages`. One note is added and printed under "About these numbers" in English and Vietnamese: `YouTube's public feed did not answer, so the newest videos have no exact date until their page is read.`
- The feed answers 200: nothing changes. No extra page is read and no note is added.
- If the channel page or the uploads playlist also fails, the run stops with the original feed sentence, so the error names the first failure. A refusal from YouTube still stops the run without a retry.
- A missing channel (404 on the channel page) still gives the existing not-found sentence.

## Misleading results it must not produce

- No invented dates, and no rhythm measured from undated videos; the existing "Not measured: … exact date" lines cover that.
- The note does not say the data is wrong or that YouTube is down; it says only what was not read.

## Evidence

Fictional pages only: a feed that answers 503, a channel page, the uploads playlist and watch pages from the existing extension-read fixtures.
