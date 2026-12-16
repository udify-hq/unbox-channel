# Extension: a simple, refined panel, report frame and options page

- Issue: [#161](https://github.com/udify-hq/unbox-channel/issues/161). No comments on the issue. The maintainer asked for simple, refined and beautiful, with every behaviour in [R12](../../docs/PRD.md) unchanged.
- PRD: [R12](../../docs/PRD.md), "What the creator sees", the progress lines, the transcript sentence, Clear data, and the options key. This spec does not add a requirement and does not edit `docs/PRD.md`.
- Already on `main`: the side panel, the options page, and the report HTML the breakdown already writes. The pictures below were taken from that build.
- Not this spec: a new signal, a new sentence, a new control, a change to the report HTML string, `src/explain.ts`, `src/config.ts`, permissions, a Chrome Web Store listing, and a live YouTube run. No README, ROADMAP, or `docs/reference.md` change. No version bump. No `package.json` change.
- Status: proposed. No extension code in this pull request. The pictures under [docs/extension-ui/](../../docs/extension-ui/) are the before state and the proposed mockups. Implementation is a later pull request, tests first, after these mockups are approved.

## What was seen

The built extension on `main` at `5eb765e`, rendered in a 400×760 side-panel window and an 880×640 options window. No YouTube page was read. The report in the frame is the engine's HTML for the fictional channel in `examples/channels/outliers-channel.json`.

The panel is one column of default controls: a 16px heading, a 14px line, a row with the channel field and **Break down**, the transcript sentence, a grey progress block, a status line, and, after a run, **EN**, **VI**, **Open full report**, **.md**, **.json**, then a 480px frame with a grey border. **Clear data** sits under that. Colours are hardcoded (`#1a1a1a` on white). There is no `color-scheme`. A capture with `prefers-color-scheme: dark` is the same file, byte for byte, as the light capture. Buttons have no focus ring of their own. A refusal and "Cleared on this machine." are the same plain paragraph.

The options page is the same type and the same hardcoded ink, with a 24px margin and a full-width key field.

| State | Picture |
|---|---|
| Empty, light | [before-empty.png](../../docs/extension-ui/before-empty.png) |
| Empty, dark (unchanged) | [before-empty-dark.png](../../docs/extension-ui/before-empty-dark.png) |
| Reading | [before-reading.png](../../docs/extension-ui/before-reading.png) |
| The run did not produce a report | [before-error.png](../../docs/extension-ui/before-error.png) |
| Done, report in the frame | [before-done.png](../../docs/extension-ui/before-done.png) |
| Options | [before-options.png](../../docs/extension-ui/before-options.png) |

## What to copy

Read for reference only, and do not push or comment there: [unslop-channel](https://github.com/udify-hq/unslop-channel), `extension/panel.html`, `extension/panel.ts` (`setStatus`) and `extension/options.html`.

Unslop draws the panel as a column that fills the side panel: a header, a scrolling main, and a footer. It sets `color-scheme: light dark` and paints with `light-dark()`. A failed check sets the status line to `error`: coral ink on a soft coral field, with padding and a radius. A quiet result ("Cleared the key…", "Saved the full report…") uses the same line with no error class, in the muted colour. A check that finished with some reads missing still shows the result; the gap is a smaller note inside that result (`.partial`), not the banner that replaces it. Focus uses a 3px ring. The language switch is a pill: the pressed language is filled, the other is quiet.

Unbox does not copy Unslop's pass/fail colours, its three step names, or its verdict block. Unbox has no verdict. The report in the frame stays the HTML file the breakdown already writes.

## Behaviour

The controls, their ids, their order and their sentences stay. The run, the reads, the cache and the downloads stay. What changes is the frame around them.

### Layout

The panel fills the side panel height. A header holds **Unbox Channel**. The main column scrolls and stacks, with a 16px page padding and a 12px gap: the existing one-line description, the channel field (label above, full width), **Break down** (full width), the transcript sentence, the progress log, the status line, the action row, then the report frame. The frame grows to fill the space under the actions (`min-height` 280px) instead of a fixed 480px. A footer holds **Clear data**, separated by a hairline. It does not compete with **Break down**.

The options page stays `open_in_tab`. A centered column, max width 36rem, padding 40px 24px. Two cards with a 14px radius and 18px padding: the key form, then the transcript sentence. No new heading and no new sentence.

There is no gear and no second way to open options. The browser's options entry stays the only one.

### Spacing, type, radius

Spacing uses 4, 8, 12, 16, 24 and, on the options page, 40. Cards and the report frame use 12px radius, inputs and the primary button 10px, the error banner and the small action buttons 8px, the language pill a full pill.

Type is system-ui. 12.5px for the transcript note and the progress log. 13px for the description, the status line and the small actions. 14px body. 14.5px semibold for **Break down**. 15px semibold for the panel title. 20px for the options title. Line height 1.45.

### Colour

Both pages set `color-scheme: light dark` and use these tokens. Ink on its background is at least 4.5:1.

| Token | Light | Dark | Job |
|---|---|---|---|
| background | `#f6f4ef` | `#161411` | page |
| card | `#ffffff` | `#221f1b` | field, log, actions |
| ink | `#1c2433` | `#f4efe8` | text and the primary button fill |
| muted | `#5c6578` | `#b7aea4` | description, note, small status, Clear data |
| line | `#e6dfd6` | `#3a342e` | borders and the header rule |
| button ink | `#ffffff` | `#161411` | label on the primary button |
| error | `#8f1d1d` | `#ffb4a8` | a run that produced no report |
| error field | `#fde8e8` | `#3a2422` | that banner's background |
| focus | `#1d4fa8` | `#9eb6ff` | the focus ring |

`:focus-visible` draws a 3px ring in the focus token, 2px outside the control. The design adds no animation. `prefers-reduced-motion` has nothing new to turn off.

### States

| State | What the creator sees |
|---|---|
| Empty | The field, **Break down**, the transcript sentence and **Clear data**. No progress, no status, no actions, no frame. |
| Reading | **Break down** is disabled. The progress log shows the lines the breakdown already prints, including `Read transcript K of M. About N transcript reads left.`, `Reading transcripts: K of M (opens each video in a background tab)` and `Read preview frames N of M`. No new step name. No duration. The frame stays hidden. |
| Error | The run returned no report. `#status` gains the class `error` and shows the sentence the run already returned, including `The breakdown takes one channel. A second channel was given, and nothing was read.` and `YouTube stopped answering (…). Nothing was retried.` The banner is the error token on the error field. The frame stays hidden. **Break down** is enabled again when the run ends, as it is today. |
| Note | A small status, with no `error` class, in the muted colour: `Type a channel, or open a channel or video page.`, `Cleared on this machine.`, and on the options page `Saved on this machine.` and `Cleared. Public pages will be read.` |
| Done | The action row and the frame are shown. The frame's document is the same HTML string as today. A report that finished with "Not measured", or with a note inside that HTML, is still Done. Those notes stay inside the report. They do not become the banner. |

A run that does not show a report is the only big error. Everything else that already uses the status line is a note.

### The report frame

The frame shows the HTML the breakdown already writes. `src/report/html.ts` is not edited. The string still matches `breakdown --from` for the same snapshot. That file is light, because its own CSS sets `color-scheme: light`. In a dark panel the frame stays a light page on the dark chrome. English and Vietnamese inside the file stay that file's own switch. The panel does not add a line, a column or a figure.

### EN/VI

**EN** and **VI** stay, in that order, and still call the handlers that set the report's language without reading YouTube again. They sit in a pill: the current language is filled (ink on the page background), the other is muted. The current one has `aria-pressed="true"`. Markdown and JSON stay English, as they do today.

### Proposed mockups

These are drawings of the tokens above, at the same window sizes, with the same fictional report in the frame. They are not a build of the extension. The implementation pull request replaces them with captures of the built pages.

| State | Picture |
|---|---|
| Empty, light | [after-empty-light.png](../../docs/extension-ui/after-empty-light.png) |
| Empty, dark | [after-empty-dark.png](../../docs/extension-ui/after-empty-dark.png) |
| Reading | [after-reading-light.png](../../docs/extension-ui/after-reading-light.png) |
| Error | [after-error-light.png](../../docs/extension-ui/after-error-light.png) |
| Note | [after-note-light.png](../../docs/extension-ui/after-note-light.png) |
| Done, light | [after-done-light.png](../../docs/extension-ui/after-done-light.png) |
| Done, dark | [after-done-dark.png](../../docs/extension-ui/after-done-dark.png) |
| Options, light | [after-options-light.png](../../docs/extension-ui/after-options-light.png) |
| Options, dark | [after-options-dark.png](../../docs/extension-ui/after-options-dark.png) |

## What this must not produce

- A new sentence, a new button, or a control whose id changed.
- A restyle of the report HTML, or a dark theme inside that file. That would make the extension's HTML differ from the CLI's.
- Unslop's pass, review and fail colours, or a verdict on the channel.
- A progress UI that replaces the engine's lines with step names, or that prints how long the run will take.
- The name "Udify" anywhere under `extension/`.
- A `package.json` change, a version bump, or a Chrome Web Store upload.
- A comment or a push on unslop-channel.

## Files the implementation will change

| File | Change |
|---|---|
| `extension/panel.html` | The layout, tokens and states above. The same ids, labels and sentences. |
| `extension/options.html` | The same tokens and the two cards. The same labels and sentences. |
| `extension/panel.ts` | The failure path sets `error` on `#status`. The empty-field prompt and Clear data do not. No other behaviour. |
| `test/extension-ui.test.ts` | The tests in the plan. New file. |
| `docs/extension-ui/` | The after pictures are taken again from the built extension. |

`src/report/html.ts`, `src/explain.ts`, `src/config.ts`, `extension/manifest.json` and `package.json` stay as they are. The build script stays as it is: both pages keep their CSS in the HTML file, so nothing new has to be copied.

## Tests written first

On the fictional fixture only. No network. The plan names each test. The token test and the `error` class test are written so they fail before the CSS and the one class exist. The control list is the case that must stay.

## Decisions closed

1. The report file is not restyled. Dark mode applies to the panel chrome and the options page. The frame stays the light document the CLI writes.
2. A missing report is the banner. A cleared cache, an empty field, a saved key, and a note inside the report are not.
3. Progress stays the engine's lines. Unslop's step list is not copied.
4. The language control stays **EN** then **VI** and still only swaps the report already on screen.
5. `docs/PRD.md` is not edited. No behaviour it names is changing.
