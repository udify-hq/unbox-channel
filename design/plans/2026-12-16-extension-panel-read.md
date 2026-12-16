# Plan: panel reads and the second-channel sentence

Spec: [design/specs/2026-12-16-extension-panel-read.md](../specs/2026-12-16-extension-panel-read.md). Issue #160.

No code until the maintainer approves the spec. Each step is a failing test on a fictional fixture, written and watched fail, before the code that makes it pass. No test reads YouTube. `src/explain.ts` and `src/config.ts` are not edited. `src/ingest/youtube.ts` is not edited. No version bump. The name "Udify" does not appear under `extension/`.

Channel ids in the tests are fictional and match `UC` plus 22 characters, for example `UCaaaaaaaaaaaaaaaaaaaaaa` and `UCbbbbbbbbbbbbbbbbbbbbbb`. They are not real channels.

## 1. A test fetcher stays a stand-in

Fixture: one fictional channel id. The fetcher records each URL and returns a short Atom feed of three long-form videos for `feeds/videos.xml`, and an empty page for anything else. No `history`, `frames`, or `comments` flag is passed. `cache` is not passed.

Test: `test/extension-panel-read.test.ts`, through `runExtensionBreakdown` with that fetcher and `refs: [id]`. The recorded URLs include `feeds/videos.xml`. They do not include `playlist?list=UU`, `youtubei/v1/browse`, `youtubei/v1/next`, `/watch?`, or a comment request. The same fetcher is then called with `cache: true`, and again with `cache: false`, still without `history`, `frames`, `comments`, or `fetchCache`. Those two calls also omit the playlist, browse, next, watch, and comment URLs. The existing `cache` field does not turn the extra reads on. This is the case that must stay quiet. All three calls pass on today's code, because `cache` is not sent to `fetchChannel`. They fail if an implementation forwards that field and a `cache: true` stand-in starts the extra reads.

Files if it fails: none for the omitted-flag call. The stand-in rule in `src/ingest/youtube.ts` stays. If a `cache: true` or `cache: false` call requests the playlist, `src/breakdown-run.ts` is forwarding the existing `cache` field and that forward is removed.

## 2. The panel options ask for the uploads playlist

Fixture: the same recording fetcher. `panelFetchOptions` does not exist yet, so the test fails on the import. The options it will return set `history`, `frames`, `comments`, and `fetchCache` to true and carry the recording fetcher as `fetcher`. They do not set the existing `cache` field. `fetchCache` is a new optional field on the breakdown run input. It is passed to `fetchChannel` as `cache`. The existing `cache` field is not.

Test: `test/extension-panel-read.test.ts`. `runExtensionBreakdown` is called with those options and one ref. The recorded URLs include `https://www.youtube.com/playlist?list=UU` plus the channel id without the `UC` prefix. The feed URL is still requested. A second call with the same fetcher and without the four flags does not request the playlist, which is step 1 again. A third call sets only `cache: true` and the fetcher, and does not request the playlist.

Files if it fails: `extension/check-options.ts` (new), `extension/run.ts`, `src/breakdown-run.ts` (pass `history`, `frames`, `comments`, and `fetchCache` through to the existing `fetchChannel` call only when set; pass `fetchCache` as that call's `cache`).

## 3. Watch pages, comments, and frames follow when the pages name them

Fixture: the feed from step 1, a playlist page that names one extra fictional long-form video id, and a watch page for a selected id that includes a storyboard spec and a comment continuation token. The image fetcher records image URLs and returns a tiny byte array. Continuation POSTs are answered with an empty JSON object. The tab reader records the video id and returns no captions.

Test: `test/extension-panel-read.test.ts`, with the panel options from step 2. The page fetcher is asked for a watch URL of a selected video, a comment read, and a continuation POST whose path is `/youtubei/v1/browse` or `/youtubei/v1/next`. The image fetcher is asked for a storyboard or a thumbnail on an `i.ytimg.com` host. The tab reader is asked for a selected video id. The snapshot source on the breakdown is not left as `rss` once the playlist videos are merged (`public-pages`). The page fetcher is not asked for a transcript URL.

Files if it fails: the same files as step 2. The relay, the pace, and the tab reader are not rewritten. If a continuation is not requested because the fictional watch page has no token, the fixture gains that token. The readers themselves stay.

## 4. Two typed channels print the PRD sentence

Fixture: the string `UCaaaaaaaaaaaaaaaaaaaaaa UCbbbbbbbbbbbbbbbbbbbbbb`. `panelChannelRefs` does not exist yet, so the test fails on the import.

Test: `test/extension-panel-read.test.ts`. `panelChannelRefs` returns those two ids. `runExtensionBreakdown` with that list and a fetcher that throws if called exits 2, prints `The breakdown takes one channel. A second channel was given, and nothing was read.`, and does not call the fetcher. One id, and one watch URL with a query and no space, each return one ref. A newline between the two ids still returns two refs. A comma between them stays one piece.

The panel source calls `panelChannelRefs` and `panelFetchOptions`. The test reads `extension/panel.ts` and asserts both names are there, the same way `test/extension-bars.test.ts` reads that file. It does not assert a full listing of the submit handler.

Files if it fails: `extension/channel-ref.ts`, `extension/panel.ts`.

## 5. Docs already say so

`docs/PRD.md` R12 Input and Reads are updated in the spec pull request. The implementation pull request does not edit them again unless a sentence drifted. README, ROADMAP, and `docs/reference.md` stay as they are. `src/explain.ts` is not updated, because no signal's computation changed.
