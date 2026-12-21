# Changelog

## [0.6.1] - 2026-12-21

- **Extension test fixes (#266).** Compare no longer crashes or stalls (it reads no per-video comments and shows which channel it is on), and its messages are in Vietnamese. History and comments read through a background youtube.com tab. A no-key read only samples long-form videos for watch pages, so comments and preview frames are read on channels with many Shorts, and the panel shows "Reading video pages · n of m". The feed's /shorts/ links mark Shorts, a partial upload history is kept and a capped history (2,000 newest uploads) says so. This video finds the channel, reads in Vietnamese and downloads .json. The .md download comes from the report, file names carry the channel, an API key can be saved in Options, and In short and topic phrases leave out Vietnamese filler words. The upload rate counts the dated span, the header names left-out Shorts, Vietnamese channels get Vietnamese draft titles, and draft titles keep a whole topic name and fill a title frame only with something a title names as a thing.
- **Report wording (#265).** Draft titles keep a whole phrase from a real title, a word that only appears inside one phrase with "you" or "we" is not shown as a channel topic, channel sign-offs ("let us know in the comments") are not shown as catchphrases, visual lines are in Vietnamese in the Vietnamese report, a colour that is only a tone (dark, light grey) is left out, "Golden length" reads "Usual video length" and "Breakout" reads "Highest views against the usual level". A launch slot names a pillar only when that pillar was measured; otherwise it gives the viewer question behind it.
- **Script structure in the Channel blueprint (#265).** When a Channel blueprint is drawn, Script structure sits in its Production system right after Opening and is part of the production prompt, instead of a separate section.
- **Channel picture in the extension (#265).** The panel shows the channel's profile picture next to its name while it reads and with the report.
- **One Download menu in the extension (#263).** The report in the side panel and in See full report no longer has its own Download / Share menu; the panel's Download menu (.md, .json, .pdf, .html) is the one place to save it. The CLI's HTML report keeps its menu.
- **Publishing (#262).** The publish workflow installs Chromium, so the extension load test runs before npm publish.

The extension manifest is 0.6.1.

## [0.6.0] - 2026-12-21

Unbox 0.6.0 is the UX review of 0.5.3: the report is shorter and describes patterns only, and the Chrome extension speaks Vietnamese, keeps recent reports, compares channels, breaks down one video and puts your own channel next to the one you study.

**Report (CLI, MCP and extension)**
- **Easier to read (#249).** Draft titles follow a real title of the frame, viewer themes name a channel topic, sign-offs and repeats are left out, and numbers say what they mean.
- **Patterns, not advice (#256).** The report says what the channel's stronger videos share and leaves out what to copy or avoid. The creator decides.
- **In short (#258).** Three lines at the top: what the top videos share, the repeated pattern, and what viewers ask most.
- **Script structure (#259).** A measured section on how the readable videos are built.
- **Each fact once (#251, #260).** One Download / Share menu at the top. "This channel" holds the key figures and Channel DNA, each fact once. Empty sections are hidden and About these numbers says why. Evidence starts closed and is drawn as tables. The Data table shows the 5 most viewed videos, with the rest behind "Show all". No CLI flags in the HTML. The blueprint sections are named Next video patterns and Channel blueprint.
- **Your channel (#253, #260).** When your channel is given, the HTML report shows it next to this channel's ranges. It is not a score and does not predict views. Below 5 long-form videos it says not measured.

**Chrome extension**
- **Vietnamese panel (#254).** The panel follows the browser language and remembers the choice.
- **Recent reports (#255).** The panel lists the last reports and reopens them without a new read.
- **Compare channels and one video (#257).** After a breakdown, compare it with up to 4 more channels, or break down the video in the open tab.
- **My channel (#260).** Options > My channel. A breakdown also reads that channel, says so first, and adds Your channel to the report.
- **CLI help, key link, store link (#248).** Shorter `--help`, a link to Options when only the newest videos could be read, and an API key guide in Options.
- **Preview images (#249).** WebP preview images are read in the extension.
- **Download menu (#245).** The panel's Download menu starts closed and offers .md, .json, .pdf and .html; See full report has the same menu.

The HTML footer says Made with Unbox 0.6.0. The extension manifest is 0.6.0. Calibration issue #17 is not finished, and the stored provisional mark stays.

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
