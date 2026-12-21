# Changelog

## [0.5.3] - 2026-12-21

Unbox 0.5.3 makes the Chrome extension load again and keeps a no-key run going when YouTube's public feed fails.

- **Extension loads in Chrome (#242).** 0.5.1 and 0.5.2 wrote a script hash into the extension's CSP, which Manifest V3 refuses, so Chrome did not load the extension. The report now runs in a sandbox page, its copy buttons keep working in the panel and in See full report, and a test loads the built extension.
- **Feed fallback (#243).** When `feeds/videos.xml` answers an error, a no-key run reads the channel page and the uploads playlist instead. Dates come only from the video pages the breakdown reads, and a note says the feed did not answer, in English and Vietnamese.

The HTML footer says Made with Unbox 0.5.3. Calibration issue #17 is not finished, and the stored provisional mark stays.

## [0.5.2] - 2026-12-21

Unbox 0.5.2 says why a public storyboard or preview image was not read. The same sentences show up in CLI Markdown and HTML, MCP, and the Chrome extension, in English and Vietnamese.

- **Storyboard reads (#237).** When a public watch page returns `LOGIN_REQUIRED` and no storyboard spec, visual style says whether YouTube asked to confirm the reader is not a bot, to confirm age, or to sign in. A spec that cannot be read, and a preview image that cannot be read, each have their own sentence. A playable page with a readable spec is still measured. Unbox does not sign in, and a withheld player response is not retried.

The HTML footer says Made with Unbox 0.5.2. Calibration issue #17 is not finished, and the stored provisional mark stays.

## [0.5.1] - 2026-12-21

Unbox 0.5.1 is the live-test fixes from the 0.5.0 report, plus the Phase 2 report-quality changes. The same findings still show up in the HTML report, the CLI, MCP, and the Chrome extension.

- **Copy buttons.** Every copy control in the HTML report and the extension uses the same path. The extension allows the report script and writes the clipboard from the panel, because the sandboxed report frame cannot.
- **PDF export.** The HTML report and the extension Download menu add Download PDF. Print CSS opens every section and keeps Vietnamese diacritics.
- **Public comments.** A public watch page that still has the comment section is kept even when player details are missing, so the first comment page can be read.
- **Four stacked sections.** What drives views, Channel playbook, Next Video Blueprint, and Build Your Channel Blueprint sit as separate full-width sections, with a quick-jump bar.
- **Surface labels.** Playbook and what-drives-views lines name the surface: title, transcript, thumbnail, length, topic, or visual.
- **Separate blueprints.** Next Video Blueprint plans one next video. Build Your Channel Blueprint is its own section for a new channel in the niche.
- **Chevrons and the date-key note.** Collapse chevrons sit on the heading row. The exact-dates note prints once under About these numbers.
- **Catchphrases.** Filler windows and truncated clauses stay out. A kept 0–30s opening is listed first.
- **Storytelling hooks.** Opening comparison also counts scene, setting, and tension. A bare month or a bare `in the` is not a setting.
- **New videos.** Videos under 7 days old stay out of the bottom opening group and the views-drop note. When too few older videos remain, the report says so. The 7-day cut stays provisional until calibration.
- **Draft titles and launch ideas.** Draft titles fill the measured title frame. Launch slots print a working title. A number in a draft is a placeholder, not a measured count.
- **Prompts.** Channel prompts name a title pattern once and do not say openings were not compared after that comparison was measured.

The HTML footer says Made with Unbox 0.5.1. Calibration issue #17 is not finished, and the stored provisional mark stays.

## 0.5.0

Unbox 0.5.0 is the reverse-engineering report. The same findings show up in the HTML report, the CLI, MCP, and the Chrome extension. Every HTML `<details>` starts open.

- **What the stronger videos share.** Channel DNA, opening hooks from the first 30 seconds, Viewer Insights from comments, and a Channel playbook sit in one report. Counts stay "seen in N of M".
- **Next Video Blueprint (Tab 1).** Each next-video idea can carry 3 draft titles, an opening direction, a target length when that was measured, and production prompts you can copy.
- **Build Your Channel Blueprint (Tab 2).** After a breakdown, Tab 2 is a channel-wide launch plan: positioning, a production system, a short launch sequence, and one prompt. It describes a plan for your own channel.
- **Opportunity Gaps.** When you compare 2 to 5 channels, the report lists measured gaps for the first channel: topics peers cover, length and cadence differences, and title angles more common among a peer's top videos.
- **What changed since the last run.** A later run of the same channel compares a compact local snapshot and shows what changed near the top of the report. The first run stays quiet. The snapshot stays on this machine.
- **README.** The English and Vietnamese READMEs are a short creator overview, with the HTML report image `report-v050.png`.
- **QA polish.** Vietnamese next-video lines stay in Vietnamese. Draft titles do not repeat the same subject word. Example channels use fictional `@handle`s. A missing handle prints the channel name with no raw `UC…` id.

The HTML footer says Made with Unbox 0.5.0. Calibration issue #17 is not finished, and the stored provisional mark stays.

## 0.4.0

Plain-language copy, the full Vietnamese report, few-video mode, and headlines that lead with a finding. The HTML footer said Made with Unbox 0.4.0.

## 0.3.0

The default breakdown, chat summary, MCP tools, Vietnamese HTML report, upload cadence, and several channels side by side.
