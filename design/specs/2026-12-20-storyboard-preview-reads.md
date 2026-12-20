# Spec: Storyboard and preview image reads

- Issue: [#237](https://github.com/udify-hq/unbox-channel/issues/237)
- PRD: R6, principles 5 and 8
- Status: written for this issue. The maintainer asked for the full implementation in chat. Spec approval stays the maintainer's chat approval of the pull request head SHA.
- Builds on: visual style on `video` and `breakdown`, and the watch-page keep from #231

This change does not bump the version. Correlation, not cause. No model call. Fictional fixtures only. No login, no cookies, no faked token, no proxy.

## What a public read showed

A signed-out watch page still carries `var ytInitialPlayerResponse = `. When `playabilityStatus.status` is `OK`, that object still has `storyboards.playerStoryboardSpecRenderer.spec`. The spec still starts with `https://i.ytimg.com/sb/`, still uses `|` levels and `#` fields, and `parseStoryboardSpec` still reads it. A sheet URL built from that spec still returns HTTP 200 from `i.ytimg.com`, with no redirect to a numbered host. The picture decoded, and the frames measured.

The same public read also returns HTTP 200 watch pages whose player status is `LOGIN_REQUIRED` and whose reason is `Sign in to confirm you're not a bot` or `Sign in to confirm your age`. Those player objects have no `videoDetails` and no `storyboards`. `ytInitialData` is still present, so `parseWatchPage` keeps the page for comments and leaves `storyboardSpec` empty. A sample of ten public watch pages from one channel was ten of those pages and zero specs.

Visitor cookies from the YouTube home page, `hl=en`, a Chrome watch page with a temporary profile, the embed page, and the WEB innertube player did not restore a spec on a bot-check page. A storyboard URL without the spec `sigh` returns HTTP 403. Thumbnails from `https://i.ytimg.com/vi/<id>/mqdefault.jpg` still return a JPEG. The report sentence `Preview images were not available` counts storyboard preview frames, not those thumbnails.

The Chrome extension fetches the same watch page with no cookies. Its host permission `https://i.ytimg.com/*` covers the spec host and the sheet host seen on this read. `i9.ytimg.com` is not required for that spec. The parser already accepts `iN.ytimg.com`. The extension still does not decode WebP; the sheet on this read was JPEG.

## Root cause

The storyboard parser and the `i.ytimg.com` fetch are intact when YouTube serves the player spec. Public channel runs report `Storyboards for 0 of 10` and `Preview images were not available for 10 of 10` because the watch-page player response is often `LOGIN_REQUIRED` and then carries no spec. The visual read treats that empty spec as `This video has no storyboard.` After the transcript walk has already read the page, the visual read does not fetch it again, and it does not keep the playability reason.

A sheet that fails after a spec was read is also reported as no storyboard. That hides a blocked or undecodable preview image.

## What changes

`parseWatchPage` still reads the spec from `playerStoryboardSpecRenderer`. If that path is empty, it takes the first `playerStoryboardSpecRenderer.spec` found on the player object. It records `playabilityStatus.status` and `playabilityStatus.reason`.

When there is no spec, the visual read uses that playability:

| Playability | Report sentence |
|---|---|
| `LOGIN_REQUIRED` and the reason asks to confirm the reader is not a bot | `Not measured: visual style. YouTube asked to confirm the reader is not a bot.` |
| `LOGIN_REQUIRED` and the reason asks to confirm age | `Not measured: visual style. YouTube asked to confirm the viewer's age.` |
| Any other `LOGIN_REQUIRED` | `Not measured: visual style. YouTube asked for a sign-in before it served the storyboard.` |
| Playability is not `LOGIN_REQUIRED`, and there is no spec | `Not measured: visual style. This video has no storyboard.` |
| A spec is present and `parseStoryboardSpec` returns no level | `Not measured: visual style. The storyboard listing could not be read.` |
| A level was chosen and no frame could be measured | `Not measured: visual style. The preview images could not be read.` |

The 10-second spacing sentence and the refusal sentence stay as they are. A refusal still stops the walk. A bot check or an age check on one video does not stop the other videos, and nothing is retried. Unbox does not sign in to get past those pages.

On a breakdown below the visual floor, a video whose status is the no-storyboard sentence still counts toward `Preview images were not available for N of M videos.` Any other status is counted as `<sentence> N of M videos.`, the same shape already used for spacing. The floor sentence `Storyboards for N of M selected videos` stays.

The saved HTML is built from the channel teardown markdown, so it also reads these sentences from the breakdown. English HTML prints the English sentence. Vietnamese HTML prints the matching sentence for each new English line, including the counted breakdown form. CLI Markdown, HTML, the MCP server, and the Chrome extension use this same core read. A playability reason is read as a string, or as the simple text when YouTube wraps it.

The extension host list stays `www.youtube.com`, `youtu.be`, `i.ytimg.com`, and `www.googleapis.com`.

## Quiet cases

- A watch page with playability `OK` and a readable spec still measures visual style.
- A watch page with playability `OK` and no storyboard still says the video has no storyboard.
- A page kept only for comments, with no player spec and no `LOGIN_REQUIRED`, still says the video has no storyboard.
- Reports still contain no image and no `i.ytimg.com` URL.

## Misleading results this must not produce

- Calling a bot-check or age-check page a video with no storyboard.
- Saying preview images were unavailable when the page never served a storyboard listing.
- Treating a failed sheet read as a missing storyboard.
- Signing in, sending cookies, or retrying after YouTube withheld the player response.
