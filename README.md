# Unbox: Channel Teardown

**English** · [Tiếng Việt](docs/readme/README.vi.md)

[![npm version](https://img.shields.io/npm/v/unbox-channel?style=flat-square)](https://www.npmjs.com/package/unbox-channel) [![npm downloads](https://img.shields.io/npm/dm/unbox-channel?style=flat-square)](https://www.npmjs.com/package/unbox-channel) [![CI](https://img.shields.io/github/actions/workflow/status/udify-hq/unbox-channel/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/udify-hq/unbox-channel/actions/workflows/ci.yml) [![license](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE) [![sister project: unslop-channel](https://img.shields.io/badge/sister_project-unslop--channel-8A2BE2?style=flat-square)](https://github.com/udify-hq/unslop-channel) [![unbox-channel MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/udify-hq/unbox-channel/badges/score.svg)](https://glama.ai/mcp/servers/udify-hq/unbox-channel)

**Learn from top channels without becoming a copy.**

![Mock of the Unbox chat summary inside a Claude chat, for a fictional channel: a headline, four key figures, next video ideas, what to learn and what not to copy, each with "seen in N of M"](.github/assets/chat-summary.png)

<sub>Mock of the chat summary, on a fictional channel.</sub>

- **What repeats, and what to change.** Each line says how often it was seen ("seen in 7 of 10 videos"), and what you would change so your channel stands apart.
- **Against that channel's usual level.** Markdown labels views relative to the usual level "Unbox estimate · not YouTube data", and a video at 3.0× or more "outperformer (provisional)". The HTML report says "Our estimate, not YouTube's numbers." once, and calls that video a breakout.
- **The number comes from code.** The same public snapshot gives the same result. A language model may explain it; it never produces the number.
- **A report you can read, or hand to an agent.** One HTML file holds English and Vietnamese. In 0.3.0, `teardown_channel` returns the channel JSON, and `break_down_channel` returns the chat summary and writes the HTML file and the share-card PNG without opening a browser. `teardown_video` and `check_differentiation` are on the MCP server.

## Try it

```bash
npx unbox-channel channel @somechannel
```

Node 22 or later. That command reads public pages and needs no key. In 0.3.0, the default command is the breakdown: `unbox-channel @somechannel`. The HTML report opens when the run finishes. `channel` above does not open a browser. The other commands, the flags, the error text and how each number is computed are in the [reference](docs/reference.md).

## What you get

- **A channel, taken apart.** Most viewed and newest long-form videos, title forms, topic groups, length, thumbnails, upload cadence and the first long-form upload. The report names the channel, and the `@handle` when it has one, and links that name to YouTube. Up to 5 channels side by side. With two or more, Opportunity Gaps lists topics a peer covers that the first channel has not, length and upload-gap differences against peers that have breakout videos, and title angles more common among a peer's top videos. A missing measure adds no row. Length says the range most videos sit in. Breakdown timestamps print as a clock. When the newest videos have markedly fewer views than the top hit, one factual note states those counts. A later run of the same channel compares a compact local snapshot and, near the top, says what changed since that earlier run. The first run stays quiet.
- **What drives views, and the channel playbook.** `breakdown` reads the selected videos' transcripts, then their public storyboard preview frames unless that walk stopped on a refusal, and prints What drives views and Channel playbook. Each line has a count. The recurrence level stays provisional until calibration. Amended 2026-12-19.
- **One video.** `video` measures the hook, the structure, the pace, and visual style from public preview frames: editing pace, footage type, framing, on-screen text and colour.
- **Your draft titles.** `diff` checks titles against the breakdowns you saved. Titles only. It does not read YouTube, and it writes no directions.
- **Next video ideas.** `breakdown` prints up to 3 directions from lines already measured. When no caller sentence is given, code writes the direction. The HTML report shows this as the third column. Every collapsible section starts open. Amended 2026-12-19.
- **Next Video Blueprint.** Each idea also gets 3 draft titles from the measured title pattern, a 30-second opening direction when openings were compared, a target length when the length range was measured, and four production prompts. A missing measure is left out. HTML and the extension can copy a title or a prompt. This is per video. It is not a channel roadmap.
- **Build Your Channel Blueprint.** After a breakdown, Tab 2 is a channel-wide launch plan: positioning, a production system, a launch sequence of at most 10 slots, and one prompt. Each line uses a measure that exists. A missing measure is left out. HTML and the extension can copy the prompt.
- **Your channel next to the reference.** In 0.3.0, `breakdown --mine <snapshot.json>` adds your channel as a column next to the reference. It takes one snapshot file and does not fetch a live channel. A row looks alike when your value is inside the reference channel's range for a change pattern, and the report prints that range. It is measured. `channel` rejects `--mine`. The breakdown is the default in 0.3.0.
- **What viewers say.** `channel` prints Viewer insights after top videos vs the rest: top viewer questions, viewer video requests, what viewers love, and friction, critiques and gaps. A recurring question can become the first next video idea. Comments are what some viewers wrote, not the audience. A quiet channel or comments turned off does not invent an insight. The new cuts stay provisional until calibration.
- **Channel DNA.** The HTML report, the Markdown, the chat summary, and the extension put a Channel DNA card at the top: the strongest title pattern, the length most videos sit in, the breakout video, the upload cadence, and a views-drop note when that note is present. A slot that was not measured is left out. The HTML card can copy the summary, download a PNG drawn on the page, and open share links for X, Facebook, and LinkedIn. Those controls stay on the page and make no network call.
- **Opening hooks.** When a breakdown has readable transcripts, the report compares the openings of the higher-view videos with the lower-view videos: the first 2 or 3 sentences of the first 30 seconds, the title, the views, and a plain callout of the difference the code measured. Six or more transcripts compare 3 and 3. Two to five use smaller groups and name the counts. Fewer than two omit the section.
- **What we can already tell.** The HTML report puts this section near the top for every channel: the upload gap, the most-viewed video against the median of the others, a title form, a title frame, and typical length, each only when that number exists. A channel with 1 or 2 long-form videos lists each video and shows Early signal. A channel with 3 to 9 long-form videos compares each video with the median of the others and shows Early signal. A channel with 10 or more long-form videos and fewer than 20 eligible videos shows Small sample. A channel with at least 20 eligible videos keeps the stricter usual-level comparison. The most-viewed comparison is an estimate. It is not a usual-level ratio and it does not predict views.

`channel` saves an HTML report in the cache folder and prints its path. `share` draws a card from the last report about what you learned. It shows no views or ratios.

**Status: 0.4.0, an early release.** It is what was on main after 0.3.0: plain-language copy, the full Vietnamese report, few-video mode, and headlines that lead with a finding. After that, the report uses What drives views, Channel playbook, and Next video ideas, and every collapsible section starts open. The HTML headline leads with a finding. "What we can already tell" is near the top for every channel. Small and new channels show a confidence badge: Early signal or Small sample. A channel with at least 20 eligible videos keeps the stricter usual-level comparison. On a channel with too few long-form videos for a usual level the headline says what can already be told, or "Not enough long-form videos to compare views yet." The footer says "Some labels may be tuned as we learn more." and Made with Unbox 0.4.0. A count of 1 is singular ("1 day", "1 video"). A first calibration run on 5 real channels kept the thresholds. Calibration issue #17 is not finished. The stored provisional mark stays. HTML sentences do not print the word. The commands are in the [reference](docs/reference.md#status) and in [ROADMAP.md](ROADMAP.md).

**Sister project:** [Unslop: AI Channel Check](https://github.com/udify-hq/unslop-channel) checks your own channel against YouTube's policies on repetitive and reused content before you publish. Use Unbox to learn from other channels, and Unslop to check that your own does not become repetitive.

## Why you can trust the number

- Every number is computed by code from public data. A language model may explain a result; it never produces the number.
- The same input gives the same output.
- Results describe what videos have in common ("seen in N of M"), never what causes views. There is no viral score and no prediction of views or revenue.
- Until calibration on real channels supports a threshold, any label (such as "outperformer" at 3× the usual level) is marked "provisional".
- Below the data minimum a part says "Not measured", with the reason. On the HTML report that reason sits under "About these numbers", and a figure card shows a computed number instead.
- Numbers that compare a video with the channel's usual level are labelled "Unbox estimate · not YouTube data" in Markdown. The HTML report says "Our estimate, not YouTube's numbers." once, and a 3× video is a "breakout (3× normal views)". The three columns are What drives views, Channel playbook, and Next video ideas. Every collapsible section starts open.

## Use it from your agent

In 0.3.0, `unbox-channel mcp` serves five tools: `break_down_channel`, `teardown_channel`, `explain_signal`, `teardown_video` and `check_differentiation`. `teardown_channel` writes a compact local snapshot of each channel it tears down. `break_down_channel` returns the fixed English chat summary and writes the HTML report and the share-card PNG without opening a browser. The summary's fourth key figure is transcripts read (`N of M`, "transcripts read for the breakdown"), or "transcripts read not measured" when none were read. The same summary is `--format chat` on the breakdown. `teardown_video` and `check_differentiation` return the same JSON as `video --json` and `diff --json`. This is in 0.3.0. The limits are in the [reference](docs/reference.md#agent-tools).

The Claude Code plugin installs the skills and the server:

```text
/plugin marketplace add udify-hq/unbox-channel
/plugin install unbox-channel@unbox
```

The plugin starts the server with `npx -y github:udify-hq/unbox-channel mcp`. That installs the default branch, which has the `mcp` command. 0.3.0 includes the `mcp` command. This release leaves that start line unchanged and does not pin `unbox-channel@0.3.0`. See [ROADMAP.md](ROADMAP.md).

![Sample Unbox report for a fictional channel, Volt Bench Repairs: a one-line finding, four key figures, every video's views against the channel's usual level with three standouts in magenta, and three columns: Keep, Change to stand apart, Do this next, each line with "N of 9"](.github/assets/report.png)

<sub>Sample of the HTML report, on a fictional channel.</sub>

## Your data

- Unbox runs on your machine. No account, no telemetry.
- It reads public YouTube pages (`www.youtube.com`), and the YouTube Data API (`www.googleapis.com`) only when `YOUTUBE_API_KEY` is set. It also reads each video's public thumbnail and storyboard preview frames (`i.ytimg.com`) to measure them. In 0.3.0, a live `channel` run also reads the first comment page of each measured video already on the snapshot. `--from` does not.
- It caches the public upload list, and the transcripts it reads from public video pages, on your machine for up to 7 days (set `UNBOX_CACHE_DIR` to move it). A later run of the same channel also keeps a compact snapshot of that channel in the same cache, so the next run can say what changed. Thumbnails are kept in that cache for 7 days too and never leave your machine; only numbers measured from them reach a report. Storyboard sheets from `i.ytimg.com` are kept in the local frame cache for 7 days, and only numbers and labels reach a report. Comments from a live `channel` run stay in the local cache. A report shows the sentence of each comment that carries a reported theme, with no limit of 2 excerpts and no limit of 10 consecutive words, and no author name. An @handle or a URL to a user's channel inside the sentence is shown as "@…". A theme name is still 1 to 10 words. The cache never leaves your machine, and reports never contain images.
- It never downloads video or audio, never signs in, and stops at the first refusal from YouTube.
- The browser extension, when you load it, reads the same public hosts (`www.youtube.com`, `youtu.be`, `i.ytimg.com`, and `www.googleapis.com` only when a key is saved). Its own fetches send no cookies. A background tab uses the YouTube session if you are signed in, and may add those videos to your watch history. Clear data removes the cache, the optional key and the saved report from the browser. Nothing is uploaded.

Reading public pages outside the official API is a risk we accept and state openly.

## What it will not do

- Predict views, virality or revenue.
- Help you imitate another channel, or reproduce other creators' scripts. It quotes one whole sentence as evidence, the sentence that contains the hook or a section's opening line, with its timestamp and video. It does not quote a full script, and it does not offer the line to reuse.
- Publish rankings of channels.
- Rate another creator's channel for policy risk.
- Analyse Shorts.

## Browser extension

The extension bundles the same engine. It does not call the CLI. A toolbar button opens a side panel. The icon is a cream tile with two short bars and one tall bar. The panel has four states. Idle: on a YouTube channel or video page the page supplies the one channel; otherwise you type an `@handle`, a channel ID, or a channel link. A channel name with spaces asks you to paste that link or `@handle`. Two channel links or handles are refused as a second channel. Running: the form is hidden, one step moves only forward, one progress bar does not move backwards, and Cancel stops the run before the next page. Done: one line (the channel, the video count and the minutes), New breakdown, and the report in the panel. Error: a plain sentence and Try again, with the raw lines behind Show details. When the uploads list cannot be read, an amber notice says only the 15 newest videos were read and offers Try again. The report is the plain-language HTML, in English or Vietnamese: What drives views, Channel playbook, and Next video ideas. Every collapsible section starts open. See full report opens that same HTML. Download is a menu of the English `.md` and `.json`, and it does not push the report down. Clear data asks before it removes the cache, the optional key and the saved report. There is no account and no telemetry.

It is built and not published. It is not part of v0.1. To try the unpacked build:

```bash
npm run build:extension
```

In Chrome, open `chrome://extensions`, turn on Developer mode, choose Load unpacked, and select `dist-extension/chromium`. If you are signed in to YouTube, a background tab uses that session and may add the videos to your watch history.

The browser keeps the cache in local storage, which is about 10 MB. A write that does not fit is skipped. That run keeps using what it already holds in memory, and the next run reads the page again. JPEG preview frames are measured by the same code as the CLI. WebP frames and the share card are not decoded here, so a frame that cannot be decoded is not measured. Frame bytes are not kept after the panel closes.

## How it is built

TypeScript, Node 22+. The public-page reader is copied from [Unslop: AI Channel Check](https://github.com/udify-hq/unslop-channel), a sister tool that checks your own channel against YouTube's repetitive-content policy (see [NOTICE](NOTICE)). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md).

## Roadmap

The ordered plan is in [ROADMAP.md](ROADMAP.md), and the requirements behind it are in [docs/PRD.md](docs/PRD.md).

- [x] 0.1.0: the `channel` command (most viewed and newest long-form videos, views relative to the channel's usual level, sorted, not labelled)
- [x] 0.2.0: the "outperformer (provisional)" label, top videos vs the rest (length, title forms, topic groups, thumbnails), the HTML report and the share card
- [x] 0.3.0: `explain` prints how each number is computed and the thresholds it uses
- [x] 0.3.0: several channels side by side (up to 5; with two or more, one column per channel and "seen in N of M channels")
- [x] 0.3.0: the HTML report is one file in English and Vietnamese; `--lang en|vi` chooses which is checked (default `en`)
- [x] 0.3.0: upload cadence and the first long-form upload (10 dated long-form videos; the HTML cadence figure is unchanged)
- [x] 0.3.0: MCP server (`unbox-channel mcp`) with `teardown_channel` and `explain_signal`
- [x] 0.3.0: `breakdown --from` prints the selected list (up to 5 most-viewed long-form videos from the last 365 days and up to 5 newest, no repeated video id) and the transcript sources, then reads those transcripts and prints keep, change to stand apart, and what not to copy. `--confirm` exits 0 before the read. The readable floor is 6, whatever the selection size. The shared check for evidence quotes is on main after #94. Amended 2026-12-16: a quote is one whole sentence, with no numeric limit, and only a Keep line carries it. Recurrence level is on keep lines only and stays provisional. The default command and `break_down_channel` are the one-command item below
- [x] 0.2.0: Channel teardown: title forms, topic groups, length
- [x] Series names under What not to copy. A series name is the same named phrase in the titles or opening lines of at least 3 videos of the reference channel. It is measured. The line names the phrase and carries no quote
- [x] 0.3.0: `unbox-channel video` measures one video's hook, structure and pace. Quotes come only from `selectQuotes`, under principle 8 as amended on 2026-12-16. A quote is one whole sentence, with no numeric limit. `teardown_video` is on the MCP server, and there is no HTML video report. Saved number files hold no transcript and no quote text
- [x] 0.3.0: visual style from public preview frames (editing pace, footage type, framing, on-screen text, colour). Sheets from `i.ytimg.com` stay in the local frame cache for 7 days. A report holds numbers and labels, not the picture
- [x] 0.3.0: `unbox-channel diff` checks draft titles against saved breakdowns. Titles only. The percentage line is printed only at or above 70, marked provisional until calibration (#17). The command writes no directions. It does not read YouTube. `check_differentiation` is on the MCP server. A saved breakdown stores `longFormTitles` and the reported title traits. A file without `longFormTitles` exits 2. The selected ten are not a fallback
- [x] 0.3.0: `breakdown` prints `## Next video ideas` after What not to copy. Up to 3 directions: a reported topic, a reported title angle from the channel teardown top-vs-rest comparison, or a keep line the caller marked with `hook: true`. If none of those survive, one keep line at recurrence medium or high can be the idea. A topic or a title trait alone is enough. The command does not write the direction sentence. It prints `Direction: an agent writes this sentence. This command does not.` Below the minimum the text starts with `No idea with enough evidence`. When top vs rest was not measured, the comparison's not-measured sentence is next. When it was measured and nothing survived, the next sentence is `No topic or title trait is more common among top videos, and no keep line has recurrence medium or high.` It ends with `More channels, or the same breakdown with --more 10, would add evidence.` `--json` and the saved breakdown file include `nextVideoIdeas`. The HTML report does not show this section. The chat summary does, in 0.3.0. `breakdown --agent-labels <file.json>` passes the caller's script skeleton (`beatOrder`), emotional premise (`premise`), signature labels (`signature`) and keep flags. A keep flag may set `hook: true`. The same object is `agentLabels` on `break_down_channel`. A payload that is not that shape exits 2 before a snapshot is loaded, with one English sentence. `readsOut` and `layout` have no argument. The chat summary is unchanged
- [x] 0.3.0: `breakdown --mine <snapshot.json>` adds your channel as a column next to the one reference that breakdown already prints. The command takes one snapshot JSON file and does not fetch a live channel. A channel id, an @handle, or a channel or video URL is refused: `breakdown does not fetch --mine. Give a snapshot JSON file. A live fetch is a later command.` The section is `## Your channel`, after next video ideas. Below 5 long-form videos it prints the not-measured sentence, which starts `Not measured: <count> long-form videos, 5 needed.`, and it has no verdict. `--json` and the saved breakdown file include `mine`. `--confirm` exits before the section. The command does not fetch the user's transcripts and passes no beat-order labels. Openings and late turn stay not measured. The HTML report and the chat summary do not show this column. `channel` rejects `--mine`. The breakdown is the default in 0.3.0. A row looks alike when the user's value is inside the reference channel's range for a change pattern, and the report prints that range. A title frame uses that line's change-line share. A script skeleton uses the half that listed it. Length and the median gap use the 25th and 75th percentiles and are not looks alike. No new threshold is added. It is measured. `explain mine` prints how the column is computed
- [x] 0.3.0: `channel` printed viewer comment themes. Amended 2026-12-19 (#215): the printed section is `## Viewer insights`, after `## Top videos vs the rest` and before `## Limits`. Four groups: Top viewer questions, Viewer video requests, What viewers love, and Friction, critiques and gaps. A group item is recurring at 2 comments. Each item shows at most 2 sample sentences. No author name. An @handle or a URL to a user's channel inside the sentence is shown as "@…". A live `channel` run reads the first comment page of every long-form video. A live breakdown and the extension keep the sampled comment read. `--from` does not fetch comments. Comments turned off: `Not measured: comments are turned off.` No comments read: `Not measured: no comments were read.` Comments read and no group reaches 2: `No recurring viewer question, request, praise, or critique showed up in the comments that were read.` The keyword comparison stays on the teardown JSON as `commentThemes`. A recurring question can be the first next video idea. The new cuts stay provisional until calibration.
- [x] 0.3.0: the default command is the breakdown (`unbox-channel @somechannel`, or `breakdown` with one channel or one `--from`). The HTML report opens when the run finishes. `channel` does not open a browser. `setup` checks the machine and does not contact YouTube. `break_down_channel` returns the chat summary, writes the HTML file and the share-card PNG, and does not open a browser.
- [x] 0.3.0: agent skills `channel-breakdown` and `video-teardown` (they only word a result; they never produce a number), and a Claude Code plugin that installs them with the MCP server. `channel-breakdown` calls `break_down_channel` and returns its summary unchanged
- [x] 0.3.0: the fixed chat summary. `--format chat` on the default breakdown and on `breakdown` prints it on stdout. The only accepted value is `chat`. `break_down_channel` returns it, writes the HTML report and the share-card PNG, and does not open a browser. The summary is English, names the channel, includes next video ideas and Viewer insights, and does not include the `--mine` column. The HTML report still does not show next video ideas or the `--mine` column. When there is no idea, the text starts with `No idea with enough evidence`. Markdown on every surface. No MCP App widget. This is in 0.3.0.
- [x] 0.3.0: `teardown_video` and `check_differentiation` are on the MCP server. `teardown_video` returns the same JSON as `unbox-channel video ... --json`. A command status of 2 is an MCP error with that command's stderr. `--transcript -` is not a tool argument, because the MCP server's stdin is the protocol. A `.srt`, `.vtt` or `.txt` path is. `check_differentiation` returns the same JSON as `unbox-channel diff ... --json`. A command status of 2 is an MCP error with that command's stderr. These tools are in 0.3.0.
- [x] #168, #169 and #170 are done: panel states with Cancel and the Download menu, the partial-read notice, the store icon, plain-language copy, the full Vietnamese report, few-video mode, and headlines that lead with a finding
- [x] 0.4.0: plain-language copy, the full Vietnamese report, few-video mode, and headlines that lead with a finding. The footer says Made with Unbox 0.4.0. The extension manifest stays 0.4.0
- [ ] Chrome extension (R12): built, not published, not part of v0.1. `npm run build:extension`, then Chrome → `chrome://extensions` → Developer mode → Load unpacked → `dist-extension/chromium`
- [ ] Calibration on the maintainer's machine (issue #17) is not finished. The "provisional" marks stay.

## Prior art

vidIQ Outliers, 1of10, OutlierKit, NexLev, Subscribr and kirbah/mcp-youtube compare videos with a channel's average or score them with AI. Unbox is open source, local, publishes its formulas, and adds the "change to stand apart" part. Details in [docs/PRD.md](docs/PRD.md#12-prior-art-and-the-gap).

## Contributing

Got a result you think is wrong? Open a [wrong call report](https://github.com/udify-hq/unbox-channel/issues/new?template=wrong-call.md). Confirmed wrong calls become test fixtures, always fictional.

Good places to start are fictional example channels, wording and translations. See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md).

## License

Apache-2.0. Not affiliated with YouTube or Google.
