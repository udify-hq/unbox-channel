# Spec: Chrome extension

> **Note, 2026-12-16 (#152).** The maintainer dropped every numeric limit on a quote or an excerpt: the transcript limits (25 words, 5 per video, 10% of the transcript, consecutive sections), the R10 limit of 10 consecutive words, the limit of 2 excerpts, and the limit of 10 consecutive words on a description excerpt. A quote is one whole sentence. For a transcript, that is the sentence containing the hook or the section's opening line. For a comment or a description, that is the sentence that carries the theme. There is no model and no number. A transcript quote is never a full script, carries its timestamp and video, and is never offered as a line to reuse. Only a Keep line carries a transcript quote. A comment shows no author name. An @handle or a URL to a user's channel inside the comment is shown as "@…". A theme name is still 1 to 10 words. The text below is the record of the earlier decision and is not rewritten. See [design/specs/2026-12-16-evidence-quotes.md](2026-12-16-evidence-quotes.md).


- Issue: [#147](https://github.com/udify-hq/unbox-channel/issues/147).
- PRD: [R12](../../docs/PRD.md), section 14 item 25, principles 1, 2, 8, 9 and 11, [G2](../../docs/PRD.md), [G6](../../docs/PRD.md) and [G8](../../docs/PRD.md), the non-goal on a Chrome extension, [section 8](../../docs/PRD.md), [section 11](../../docs/PRD.md), and the [Surfaces](../../docs/PRD.md) row for the Chrome extension.
- Shape, read for reference only: the published extension in [udify-hq/unslop-channel](https://github.com/udify-hq/unslop-channel), its `extension/` folder, `scripts/build-extension.js`, the README section "Browser extension", and `design/specs/2026-12-07-browser-extension.md`, `2026-12-08-extension-transcripts.md` and `2026-12-08-extension-page-relay.md`. This repository does not push to that one and does not comment on it.
- Already on `main`, and left as it is: the CLI, the MCP server, the skills, the plugin, the hidden Chrome transcript reader, and every earlier spec that left a browser extension out of its own scope. Those specs stay as they are. This spec does not reopen them. R12 is not part of v0.1. It is not built.
- Not this spec: `watch` (#30), a new signal, a new threshold, a new number, a change to `src/explain.ts` or `src/config.ts`, selection flags, several channels in one view, a video HTML report, a title check, `--mine`, viewer comment themes, a share action, other browsers, a title or a script or a thumbnail written for the creator, a public ranking, and a rating of another channel's policy risk. This pull request writes no code. It does not edit `src/` or `package.json`.
- Status: decided by the maintainer on 2026-12-16. The eight questions are closed. This spec records the answers. It does not leave them open.

## What it does

The extension asks for the one-channel breakdown the engine already computes, from a side panel in Chrome. The engine is bundled, so no CLI is needed. The functions are the same pure functions: a snapshot in, numbers and evidence out. The extension adds no signal, no threshold and no number. It never produces a number of its own. A judgment line stays marked judgment. For the same data, the report matches the CLI.

A toolbar button opens the side panel. The service worker only opens that panel. It does not start a run. The creator asks from the panel.

**Input.** One public channel, in a form the default breakdown already accepts: an `@handle`, a channel ID (`UC…`), a channel link, or a link to one of its videos. On a YouTube channel page or a video page, the page supplies that one channel from the URL: a channel id, a handle, or a video id. Otherwise the creator types it. A handle or a video id is resolved the way the CLI already resolves it, with a public read that sends no cookies. A second channel is refused with `The breakdown takes one channel. A second channel was given, and nothing was read.` and nothing is read. Long-form only. Shorts stay out.

**What the creator sees.** The report in the panel, in English or Vietnamese. **Open full report** opens the same HTML, built in the extension, that `breakdown --from` writes for the same data. No CLI is called. **.md** and **.json** download that report. Markdown and JSON stay English, as they do on the CLI. The HTML includes the next video ideas section the breakdown HTML already writes, because those lines are the engine's. The `--mine` column stays out because that HTML is the no-`--mine` file. The footer item "your channel next to the reference" may remain. It is the existing "not in this version" line, not a column. What not to copy stays in the breakdown text and the breakdown JSON, and it is not added as a column. `--lang` still chooses which block is checked when the HTML file opens. The panel's EN | VI control is that same choice.

Every count is the engine's count, "seen in N of M". A label or level shown before calibration stays "provisional", next to the count. A figure relative to the usual level still carries "Unbox estimate · not YouTube data". Below a minimum, the line is still "Not measured", with the engine's reason. When no pattern passes, the report still says "No clear pattern". Wording stays correlation. The extension does not predict views, revenue or RPM, and it has no viral score.

The extension says what it will read before it reads it, and it reads only because the creator asked. It does not scan in the background and it has no schedule. Before transcripts are read, the breakdown still names the videos it will read. Progress stays `Read transcript K of M. About N transcript reads left.` and `Read preview frames N of M`. The tab reader adds `Reading transcripts: K of M (opens each video in a background tab)`. Those lines print no duration and no estimate of how long the run will take. The waits below are not printed.

**Page relay.** YouTube refuses the continuation POSTs when they come from an extension page. A content script on `https://www.youtube.com/*` only, run at `document_idle`, answers `{ type: "unbox-relay", url, body }` only when the sender is this extension and the URL's origin is exactly `https://www.youtube.com` and the pathname is exactly `/youtubei/v1/browse` or `/youtubei/v1/next`. It POSTs with `content-type: application/json` and `credentials: "omit"`. It sets no other header. Nothing is rewritten. Any other message or URL is refused. The panel asks the open youtube.com tabs, the active one first. GETs go straight to `fetch`. One request at a time, 500 ms apart, never retried, stop at the first refusal. When no youtube.com tab is open, the error is `Open any youtube.com page so the extension can read the channel's history and comments.` When a youtube.com tab is open but has no relay yet, the error is `Reload the YouTube tab once, then check again.` Neither is turned into an HTTP status, and neither becomes "No clear pattern". When the run stops before a snapshot exists, the sentence is `YouTube stopped answering (<message>). Nothing was retried.` No video or audio is downloaded. The extension does not sign in, fake a token, or rotate proxies.

**Transcripts.** The extension's tab reader is its own transcript path. The CLI's hidden Chrome reader is unchanged. The bundle does not load `playwright-core`. For each video the breakdown already selects, the panel opens `https://www.youtube.com/watch?v=<id>&hl=en` with an inactive tab, mutes it, and sends `{ type: "unbox-transcript" }` to the content script. The content script answers only this extension, and only on a `www.youtube.com/watch` page. It pauses the video, waits up to 12 s for the page's own "Show transcript" button, and returns the panel's timed lines. The panel waits at most 20 s, then closes the tab. The tab is closed in a `finally` block, including when the read fails, the message times out, or Clear data makes the run stale. One tab at a time, at least 1.5 s apart. Never retried. A missing reply, a failed message, or a timeout is not read. It is not "no captions". A ready page with no transcript button is "no captions". A missing URL, or a consent or verification page, stops the remaining reads and counts as not read. When the creator is signed in, that tab uses the browser's YouTube session and can add the video to watch history or count a view. The panel and the options page say that in one line. The extension's own requests still send no cookies. The extension never reads cookies or account data, and it sends nothing from the tab other than the transcript lines. The extension posts nothing and edits nothing on YouTube. It does not change a video's title, description or comments. A watch-history entry or a view from that signed-in tab is the exception the maintainer accepted with this path. It is not a post and not an edit.

**Storage.** Cache entries, the optional API key and the saved report live in the extension's local storage. Cache keys and expiry stay the durations in section 11. The key is sent only to `www.googleapis.com`, and only when it is set. With no key, that host is not contacted. **Clear data** waits for cache writes still in flight, then empties local storage. A run that started before Clear data does not save or show its report afterwards.

**Permissions.** Manifest V3. `permissions` are exactly `storage` and `sidePanel`. `host_permissions` are exactly `https://www.youtube.com/*`, `https://youtu.be/*`, `https://i.ytimg.com/*` and `https://www.googleapis.com/*`. Forbidden in `permissions`: `tabs`, `history`, `cookies`, `webRequest`, `webNavigation`, `privacy`, `scripting`, `declarativeNetRequest`, `declarativeNetRequestWithHostAccess`. `side_panel.default_path` is `panel.html`. The content script is the one relay above.

**Published.** On the Chrome Web Store. The CLI, the MCP server, the skills and the plugin remain the way to do everything else.

## Decisions

Closed by the maintainer on 2026-12-16.

1. **Where the analysis runs.** On the creator's machine. Nothing is uploaded. A remote computation is not built.
2. **Local CLI or a bundled engine.** The engine is bundled. No CLI is needed. The extension does not talk to a local CLI or to the MCP server.
3. **Which pages, and where the channel comes from.** On a YouTube channel or video page, the page supplies the one channel. Otherwise the creator types it. A Shorts page is not a source. Search and home do not supply a channel.
4. **Permissions.** The set in **Permissions** above. `www.googleapis.com` is contacted only when a key is set.
5. **Chrome Web Store.** Published there.
6. **The CLI's hidden Chrome reader.** Left as it is. This requirement does not join that reader to the extension and does not replace it.
7. **Transcripts.** Read in a muted, paused background tab, one selected video at a time, from the page's own "Show transcript" panel, then the tab is closed. An open page is not used as a transcript source by itself. The creator's paste stays the CLI's first source and is not this path.
8. **How the report is shown.** In the panel. **Open full report** opens the same HTML, built in the extension, that `breakdown --from` writes for the same data. **.md** and **.json** can be downloaded. English or Vietnamese in the panel and in that HTML file. Markdown and JSON stay English.

## Acceptance

The PRD's five bars. The plan names the tests. They are written after this spec is approved, on a fictional fixture, and they do not contact YouTube.

| # | Bar |
| --- | --- |
| 1 | On a fictional snapshot the breakdown already accepts, `assert.equal(extensionHtml, breakdownHtml)`, where `breakdownHtml` is the HTML `breakdown --from` writes with no `--mine`. That string includes `Next video ideas`. The panel's Markdown and JSON equal the CLI's for the same snapshot. No line the engine did not produce. |
| 2 | Below a minimum, the part stays "Not measured" with the engine's reason. A pattern that does not pass stays quiet, including "No clear pattern". |
| 3 | A page the existing cache already serves is not read again. Durations stay those in section 11. Nothing from a read is uploaded. The report contains no image read from YouTube and no quote over the principle 8 cap. |
| 4 | A run contacts only `www.youtube.com`, `youtu.be`, `i.ytimg.com`, and `www.googleapis.com` when a key is set, and only after the creator asks. There is no telemetry. A refusal stops the read and nothing is retried. When the run stops before a snapshot exists, the sentence is `YouTube stopped answering (<message>). Nothing was retried.` |
| 5 | There is no `watch`, no schedule, and no read the creator did not ask for. The extension posts nothing and edits nothing on YouTube. A signed-in transcript tab can add a watch-history entry or a view, and the panel says so. It does not analyse Shorts. |

## What this must not produce

- A number, a signal, a threshold, or a label the engine did not already produce. `explain` gains nothing.
- A background scan, a schedule, or `watch`. The transcript tabs are part of a run the creator asked for. The service worker does not start one.
- A post, an edit, or a change to a video's title, description or comments. A signed-in transcript tab may still add watch history or a view, and the panel says so.
- A second channel, a several-channel view, or a video HTML report.
- `--drop`, `--add`, `--more`, or `--confirm` on the extension. Those stay flags on the CLI. The breakdown's own selection still applies when it runs.
- A title check, `--mine`, viewer comment themes, or a share action added by the extension. `diff` and `share` stay commands.
- An edit to the CLI's hidden Chrome reader, the MCP server, the skills, or the plugin.
- A header set, removed or rewritten on a relayed request. A token generated or copied. Another YouTube app imitated.
- A live YouTube read, a real channel in a fixture, a version bump, or a change to `package.json` in this pull request.
- A comment or a push on udify-hq/unslop-channel.

## Files

This pull request edits this spec, its plan, and R12 in `docs/PRD.md` (the requirement, the non-goal, the Surfaces row, section 8, section 11 and item 25). It writes no code.

A later implementation, after the maintainer approves this spec, adds `extension/`, `scripts/build-extension.js`, and the tests named in the plan. Code copied from unslop-channel is listed in `NOTICE` in that pull request. This pull request copies no code, so it does not edit `NOTICE`. The build bundles the panel for the browser and aliases `playwright-core` to a stub, so the bundle never loads the CLI's Chrome reader. It does not change how a number is computed. It does not edit the CLI's hidden Chrome reader. If the bundle cannot be built without changing a computation under `src/`, the work stops and names the file. It does not edit that file in order to make the bundle pass.

| File | Role |
| --- | --- |
| `design/specs/2026-12-16-chrome-extension.md` | This spec |
| `design/plans/2026-12-16-chrome-extension.md` | The tests, written after approval |
| `docs/PRD.md` | R12, rewritten to these decisions |
| `src/`, `package.json` | Not edited in this pull request |
