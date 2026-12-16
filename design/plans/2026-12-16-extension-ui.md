# Plan: extension panel, report frame and options page

Spec: [design/specs/2026-12-16-extension-ui.md](../specs/2026-12-16-extension-ui.md). Issue #161.

No code until the maintainer approves the spec, including the mockups linked from it. Each step is a failing test, written and watched fail, before the code that makes it pass. No test reads YouTube. `src/report/html.ts`, `src/explain.ts` and `src/config.ts` are not edited. No version bump. No `package.json` change. The name "Udify" does not appear under `extension/`.

The channel in the pictures is the fictional one in `examples/channels/outliers-channel.json`. Channel ids in a new test are fictional, `UC` plus 22 characters.

## 1. The controls stay

Fixture: the built panel and options markup, not a live page.

Test: `test/extension-ui.test.ts`. It reads `extension/panel.html` and `extension/options.html` and asserts the ids and the visible labels that exist today: `#channel`, `#run` with "Break down", `#progress`, `#status`, `#lang-en-btn` "EN", `#lang-vi-btn` "VI", `#open` "Open full report", `#md` ".md", `#json` ".json", `#report`, `#clear` "Clear data", and the transcript sentence `If you are signed in to YouTube, a background tab uses your YouTube session and may add the videos to your watch history.` The options page keeps `#api-key`, `#saved`, "YouTube Data API key (optional)", "Save", `Sent only to www.googleapis.com, and only when a key is saved. Leave it empty to read public pages.` and the same transcript sentence. Neither file contains the name "Udify".

This passes on today's markup. It fails if a restyle drops or renames a control.

Files if it fails: `extension/panel.html`, `extension/options.html`.

## 2. A missing report is the banner, and a note is not

Fixture: `bootPanel` with a storage stub, as `test/extension-panel.test.ts` already builds one. No fetcher that contacts YouTube. One submit has an empty field. One submit uses a channel id and a `fetch` stub that throws, so the run returns no report.

Test: `test/extension-ui.test.ts`. The empty field sets `#status` to `Type a channel, or open a channel or video page.` and does not add the class `error`. The thrown run sets `#status` to the sentence the run returned and adds the class `error`. The report frame stays hidden. Clear data sets `Cleared on this machine.` and removes `error`.

The class is absent today, so the thrown-run assertion fails until `extension/panel.ts` sets it. The empty-field assertion passes today and must still pass.

Files if it fails: `extension/panel.ts`. The CSS that paints `.error` is step 3.

## 3. Light and dark tokens

Fixture: the two HTML files.

Test: `test/extension-ui.test.ts`. Both files contain `color-scheme: light dark` and the tokens from the spec: background `#f6f4ef` and `#161411`, ink `#1c2433` and `#f4efe8`, muted `#5c6578` and `#b7aea4`, error `#8f1d1d` and `#ffb4a8`, and a `:focus-visible` rule. The panel frame is not given a fixed `height: 480px`.

This fails on today's hardcoded `#1a1a1a` and the 480px frame.

Files if it fails: `extension/panel.html`, `extension/options.html`.

## 4. The report string is untouched

The existing parity test, the one that compares the extension's HTML with `breakdown --from` on a fictional snapshot, is run and must stay green. No new assertion is added there. `src/report/html.ts` is not in the diff.

Files if it fails: none. Revert any edit to the report renderer.

## 5. Pictures from the build

After the tests pass, `npm run build:extension` and capture the same states as the spec's after table, from `dist-extension/chromium/panel.html` and `options.html`, at 400×760 and 880×720, light and dark. Replace the files in `docs/extension-ui/` whose names start with `after-`. The before pictures stay. The report in the done frame is the fictional engine HTML, not a live channel.

`docs/PRD.md`, README and ROADMAP are not edited. `src/explain.ts` is not updated, because no signal's computation changed.
