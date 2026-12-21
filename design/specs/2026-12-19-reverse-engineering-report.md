# Spec: reverse-engineering report and next video ideas

- Issue: [#202](https://github.com/udify-hq/unbox-channel/issues/202).
- PRD: [R3](../../docs/PRD.md), [R7](../../docs/PRD.md), [R8](../../docs/PRD.md).
- Status: approved by the maintainer on 2026-12-19, including the later note that every HTML `<details>` opens by default.

## What changes

The report is a reverse-engineering read of one channel. Whether to adopt or adapt a pattern is the reader's decision. User-facing Markdown, HTML, the Chrome extension panel, the chat summary, and the share card do not tell the reader what to copy or what not to copy.

The three main blocks, in English and Vietnamese, are:

1. **What drives views** / **Công thức kéo view**. Factors linked to the channel's stronger videos: title patterns, topics, length, opening or hook, thumbnails, and posting cadence, with example titles when the report already has them.
2. **Channel playbook** / **Khuôn mẫu & dấu ấn kênh**. Repeatable patterns and signatures: title frames, 5-word catchphrases, series names, visual style, and recurring motifs. The lines stay measured. They are not labelled as things to avoid.
3. **Next video ideas** / **Ý tưởng video tiếp theo**. Up to 3 directions written by code from blocks 1 and 2. A direction is not a title. Headings hide internal ids. Each idea prints at most 3 supporting bullets.

Technical next steps, such as running a breakdown, comparing 2–4 channels, or setting `YOUTUBE_API_KEY`, leave the three blocks. They appear in the footer or the data-note section only when that step is relevant.

The footer adds one note:

- English: `For studying channel structure and optimizing your own original videos.`
- Vietnamese: `Dùng để tham khảo cấu trúc kênh và tối ưu nội dung gốc của bạn.`

The Markdown breakdown opens with `## Summary`, 3 to 5 plain-language bullets, and `## Your next video`. `--confirm` prints the summary and does not print Your next video. `--json` keeps JSON on stdout.

When no caller sentence is given, code writes the direction from the measured idea. The command passes no sentence. The printed line is never `Direction: an agent writes this sentence. This command does not.`

Every `<details>` in the HTML report is `<details open>`. The Download menu in the extension panel starts closed (amended 2026-12-21 at the maintainer's request).

## What stays

The underlying signals stay: title frames, 5-word catchphrases, series names, visual style, title patterns, topics, length, thumbnails, and cadence. JSON field names `keep`, `change`, and `notToCopy` stay, so a saved breakdown remains readable. Counts, evidence, and the estimate label stay.

## What this must not produce

- User-facing labels or sentences that police copying: `What to avoid copying`, `What not to copy`, `don't copy`, `avoid copying`, `Stand apart`, `keep vs change`, or `If your channel copies this`.
- Raw internal ids such as `keep:title-you` or `change:visual-style` in user-facing headings or bullets.
- A video title, a script, or a prediction offered as the next-video direction.
- A closed `<details>` in the HTML report or the extension panel.
- A version bump, a real channel in a fixture, or a live YouTube read.

## Files

| File | Role |
| --- | --- |
| `src/signals/breakdown.ts`, `src/signals/visual-style.ts`, `src/signals/mine.ts` | Neutral line text |
| `src/signals/next-video-ideas.ts` | Code-written direction, hidden ids, at most 3 supporting bullets |
| `src/report/html.ts`, `src/report/wording.ts`, `src/report/build.ts`, `src/report/chat.ts`, `src/report/card.ts`, `src/report/headline.ts` | Three blocks, footer note, open details, Markdown summary |
| `src/breakdown-run.ts` | Summary and Your next video |
| `extension/panel.html` | Download menu starts closed (amended 2026-12-21) |
| `src/explain.ts`, `docs/PRD.md`, `README.md`, `ROADMAP.md`, `docs/reference.md` | Same wording as the report |
| `test/reverse-engineering-report.test.ts` | Fictional fixtures, including quiet cases |
