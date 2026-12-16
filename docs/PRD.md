# PRD: Unbox, Channel Teardown

> **v0.1, approved 2026-12-07**, including the name "Unbox: Channel Teardown" and the proposals in section 14. Where this document says "proposed", that is the approved option. **Amended 2026-12-07** (section 14, items 7–11): preview frames may be cached locally, labels may be shown before calibration when marked "provisional", short quotes are allowed as evidence, and patterns carry a recurrence level. **Amended again 2026-12-07** (section 14, items 12–15): one sentence with a channel gets a report that opens by itself (R2 no longer waits for confirmation), a one-screen summary with evidence and share card (R8), and the user's own channel next to the reference (R9); visual style moves into v0.1 as part of the video teardown (R6, item 16); next video ideas (R7), viewer comment themes (R10) and thumbnail patterns of top videos (R11) join v0.1, and the inflection point leads the summary when there is one; a separate "What not to copy" part lists the reference channel's signature elements; up to 5 channels per run (items 17–22). Every threshold is Unbox's own, not YouTube's, and is marked "provisional" until calibration (section 10) supports it. **Amended 2026-12-16:** R12, a Chrome extension. It is a requirement, it is not part of v0.1, it bundles the engine, and it does not include `watch`. The eight decisions are item 25. Open questions are in section 14.

Status: living document. The maintainer's Notion page is the source of truth; this English copy follows it. The order of work is in [ROADMAP.md](../ROADMAP.md).

## 1. Summary

Unbox answers one question: *What's working in my niche, and what do I need to do differently?*

A creator gives Unbox one or a few reference channels. Unbox takes each channel apart layer by layer: upload cadence, title forms, top and newest videos, topic groups, length, videos that did well against the channel's own usual level. It then reads the transcripts of 10 representative videos to describe the hook, structure and pace. The result is a **breakdown** in two parts: **keep** (the system worth learning) and **change to stand apart** (what would make your channel a copy). Every line says how often it was seen, for example "seen in 7 of 10 videos", with the videos as evidence. Creators can then check their own draft titles against the channels they studied before making a video.

Getting there takes one sentence: the creator types or pastes a channel, and the report opens by itself. Its first screen sums up the channel in under a minute; every line opens its evidence in one click; and a share card lets the creator show what they learned and their own angle, without turning the report into a verdict on someone else's channel.

Promise: **"Learn from top channels without becoming a copy."** Tagline: **"Learn the system, change what makes you a copy."**

Unbox is an open-source, free engine that runs on the creator's machine, used through a CLI, an MCP server and agent skills. It is a sister tool to Unslop (a channel check against monetization risk): Unbox says what to learn, Unslop says not to copy so closely that the channel reads as repetitive. Numbers are computed by code. An agent only explains and answers the judgment parts; it never creates or changes a number. A Chrome extension is a further surface (R12). The engine is bundled in it. Built. Not published yet. Not part of v0.1.

**Name:** Unbox: Channel Teardown. npm package `unbox-channel`, MCP Registry name `io.github.udify-hq/unbox-channel`.

## 2. Problem

1. **Learning from other channels is how faceless creators choose a direction, but learning by eye goes wrong.** Absolute views make an ordinary video on a big channel look like a lesson. Views have to be compared with that channel's own usual level.
2. **Existing tools stop at ideas and numbers.** They find videos that did well and let an AI guess why. Creators distrust AI suggestions that come without evidence.
3. **Learning too closely produces a copy, and copies are what YouTube declines to monetize.** YouTube's monetization policy page has a "Generic or Repetitive Content" section (videos within a channel that are interchangeable) and an "Unsatisfying or Off-putting Content" section (including imitating an existing format or story so closely that videos are interchangeable). No tool both teaches what is working and says what to change so as not to become a copy.
4. **The policy has no numbers.** The policy page gives allowed and not-allowed examples, but no threshold. Creators need a transparent measure that is honest about its level of evidence.

## 3. Who it is for

| User | What they need | How they use Unbox |
| --- | --- | --- |
| Operator of a long-form faceless channel | Know the system behind reference channels in the niche, and what to change to stand apart | Channel teardown and channel breakdown on 1–5 reference channels |
| Creator about to start a channel, or a few months in | Pick a direction without becoming a copy | As above, then check draft titles |
| Script writer, channel manager | Hook, structure and pace of a top video, with timestamps | Video teardown |
| Creator who produces with an agent (Claude Code, Codex, Grok, Cursor) | Call it from the agent, get JSON | MCP server, skills |

Not a target user: someone who wants to imitate another channel, or wants a tool that predicts which video will go viral. Shorts are out of scope.

## 4. Goals and non-goals

### Goals

- **G1. Compared with the channel itself.** "Top video" and "did well" are always relative to that channel's usual level.
- **G2. Deterministic.** The same input gives the same numbers. No model call in the computation.
- **G3. Every pattern has a count.** Every "keep" and "change" line says "seen in N of M" and lists the videos that show it.
- **G4. Learn without becoming a copy.** Every breakdown has a "change to stand apart" part; each line is tied to the policy and official example it rests on, with its level of evidence.
- **G5. Honest about evidence.** Before calibration, every label or level is marked "provisional" and shown next to its count. Below the data minimum, "Not measured" with the reason.
- **G6. Private and free.** Runs locally, no account, no telemetry, no paid key required. `YOUTUBE_API_KEY` is optional.
- **G7. Agent-neutral.**
- **G8. One sentence to a report.** After a one-time install, one command or one sentence with a channel produces the report and opens it. No required setup step, no confirmation to wait for; anything to fix is asked only when it blocks the run. In 0.3.0, since #119, one channel or one `--from` snapshot does this and the HTML report opens. In 0.3.0, a sentence inside an agent is `break_down_channel`, which returns the chat summary and writes the HTML file without opening a browser. That summary is in 0.3.0.
- **G9. Worth keeping and sharing.** The report leads with a one-screen summary and a clear next step, shows its evidence, and can be shared as a card about what the creator learned, never as a rating of the reference channel.

### Non-goals

- Predicting views, virality, revenue or RPM. There is no "viral score". How often a pattern recurs is shown as a recurrence level (high, medium, low) next to its count, never as a prediction.
- Stating causes. Reports say "seen in 7 of 10 top videos", never "X makes videos go viral".
- A kit for imitating a channel, a voice profile for imitation, or suggestions to reuse characters, art style, logos, distinctive layouts or verbatim wording. Short quotes shown as evidence (section 5, principle 8) are never offered as lines to reuse.
- Rating policy risk or "health" of someone else's channel. The "change" part is about *your* channel looking like the reference channel; it never says the reference channel breaks a rule.
- Downloading video or audio. Signing in. Faking verification tokens, solving CAPTCHAs, rotating proxies. When blocked, stop and switch to the fallback.
- Background scanning or scheduled channel tracking. (An opt-in `watch` command that the user runs by hand is a candidate for a later version; see section 14.)
- Using a Chrome extension to compute new numbers, to scan or schedule a run the creator did not ask for, or to send data off the machine. R12 bundles the engine and asks for the one-channel report only when the creator asks. A requested run may open muted, paused background tabs, one at a time, to read transcripts. That is not a background scan.
- Estimating another channel's RPM or revenue; guessing another channel's monetization status.
- Writing titles, scripts or thumbnails for the creator. Next video ideas (R7) give a direction (topic, angle, hook type) with its evidence, never a finished title or script.
- Public rankings or leaderboards of other people's channels.
- Shorts.

## 5. Product principles

Binding. A change that breaks a principle is not merged.

1. **Numbers are computed by code.** Pure functions: data in, numbers and evidence out. No network or model calls in the computation.
2. **Measured or judgment, always labelled.** Every line carries `measured` or `judgment`. An agent's judgment never changes a number and is never presented as a measurement.
3. **Correlation, not cause.** Fixed wording: "seen in N of M videos", "N of M top videos vs K of L others". Never "makes", "secret", "formula", "what works", "clone", "safe", "viral score".
4. **Before calibration, labels are provisional.** Every score or estimate carries the label *"Unbox estimate · not YouTube data"* and the signals behind it. A label or level (the "outperformer" label, the recurrence level) may be shown before calibration only when it is marked "provisional" and printed next to the count it rests on. Calibration (section 10) is still required before the mark is removed.
5. **Below the minimum, "Not measured".** With the count and the reason. No guessing.
6. **When nothing stands out, say so.** If no pattern passes the threshold, report "No clear pattern" and stop.
7. **Every "change" line has a basis.** Each line states the measured signal, the policy section and official example it is compared with (`docs/policy-map.md`), and the level of evidence ("official example", "creators' reports", "inference only"). YouTube publishes no numeric thresholds; every threshold is Unbox's.
8. **No one else's work leaves the user's machine, and reports quote only what is needed.** Transcripts and public preview frames (storyboards) read from public pages are cached on the user's machine for 7 days, as in Unslop, so that a second run does not read the same pages again; the cache is local, never committed or sent anywhere. Reports never re-output images read from YouTube; the only image Unbox makes is the share card (R8), which it draws itself and which holds no third-party image. Reports may quote a short verbatim line as evidence: the hook line, and the opening line of a section the breakdown names, each with its timestamp and video. Cap (proposed; the approved #28 spec set these numbers): one sentence of at most 25 words per quote, at most 5 quotes per video, and never more than 10% of that video's transcript words; never a full script and never two consecutive sections. Public comments (cached 3 days) and thumbnails (cached 7 days) follow the same rule: they go only to the local cache, never into the repository, fixtures or reports, apart from R10's excerpts of at most 10 consecutive words and with no author names.
9. **Runs only when asked.** Each command says what it will read before it reads it; it does not wait for a confirmation unless the user asks it to (`--confirm`). Nothing runs in the background. There is always a fallback: the user pastes a transcript or gives a file.
10. **Open thresholds.** Printed by `explain`, adjustable in configuration.
11. **Read-only.** Never posts, edits or changes anything on any channel.

## 6. Requirements

| ID | Requirement | v0.1 |
| --- | --- | --- |
| R1 | Channel teardown | Yes |
| R2 | Channel breakdown: pick 10 videos, read transcripts, go deeper | Yes |
| R3 | Two-part breakdown: keep, change to stand apart | Yes |
| R4 | Video teardown: hook, structure, pace, visual style, with timestamps | Yes |
| R5 | Differentiation check | Yes, titles only |
| R6 | Visual style from public preview frames, shown in the video teardown and the breakdown | Yes (moved into v0.1 on 2026-12-07) |
| R7 | Next video ideas for the user's channel, built from the breakdown's evidence | Yes (moved into v0.1 on 2026-12-07) |
| R8 | Report experience: one-screen summary, evidence in one click, how to unlock each "Not measured", share card, chat summary inside agents | Yes |
| R9 | Your channel next to the reference channels (`--mine`) | Yes |
| R10 | Viewer comment themes: top videos vs the rest | Yes |
| R11 | Thumbnail patterns: top videos vs the rest | Yes |
| R12 | Chrome extension | No (added 2026-12-16) |

### R1. Channel teardown

**Input.** Up to 5 reference channels per run, each given as an `@handle`, a channel ID (`UC…`), a channel link, or a link to any of its videos (Unbox reads the channel from the video page), separated by spaces in a command or written in one sentence to an agent; or a JSON channel snapshot (offline, for tests). Long-form videos only. Public data only.

| Mode | Source | Coverage |
| --- | --- | --- |
| No key | Public uploads playlist (whole history: id, title, length, rounded views, upload order), feed (15 newest, with dates), video pages of sampled videos (date, views, description, category) | Whole history; exact dates only for the newest and sampled videos |
| With `YOUTUBE_API_KEY` | YouTube Data API | Whole history, with exact dates and views |

**Output:**

| Part | Measured by code | Agent judgment |
| --- | --- | --- |
| First upload | The oldest known long-form video (a known length over 180 seconds), and only when that video has an exact date. A later dated video is not used instead. Shorts and videos of unknown length older than that video are counted, and they are not the first long-form upload. Channel age runs from that date to the snapshot time | No |
| Cadence | Videos per month, the median gap and the UTC weekday, for the whole history and per calendar quarter. A month is 30 days. Minimum: 10 dated long-form videos. The 80% dated-share gate is not applied to this section | No |
| Title forms | Word count, numbers, questions, "you/your", capitals, brackets, colons; repeated title frames (reusing Unslop's string comparison) and how many videos each appears in | Name the angle and promise of a frame |
| Top and newest videos | Top by absolute views and by ratio to the usual level (section 7); 10 newest | No |
| Topic groups | Titles (and descriptions) grouped by shared keywords; per group: video count, median views, median ratio | Name the group. Reports say "group", not "cluster" |
| Length | Length distribution; median length per period and for top videos vs the rest | No |
| Inflection point | The position (upload order, and date if known) where the channel's usual level rises clearly and stays; cadence, length, title forms and topic groups before and after | Describe what changed |

**Upload cadence, on `channel` today** (in 0.3.0, since #82). Each channel's Markdown has an Upload cadence section. The same counts are on the teardown JSON as `cadence`. With several channels, that section stays on each channel's own teardown. The side-by-side summary stays title traits, title frames, topic groups, traits more common among top videos, thumbnail families and the inflection point. `explain` lists `cadence` after `length`. `explain cadence` prints how the section is computed. The first upload is the oldest known long-form video, and only when that video has an exact date. A later dated video is not used instead. Shorts and videos of unknown length older than that video are counted, and they are not the first long-form upload. Channel age runs from that first long-form date to the snapshot time. The snapshot time is the time passed into the teardown, or the snapshot's `fetchedAt` when that parses. The teardown does not read the clock. With no snapshot time, or a snapshot time before that date, channel age is not measured. Cadence is videos per month, the median gap and the UTC weekday, for the whole history and per calendar quarter. The minimum is 10 dated long-form videos. The 80% dated-share gate is not applied to this section. A month is 30 days. Videos per month is the dated long-form count divided by the span from the first dated long-form upload to the latest, measured in months of 30 days. That span ends at the latest dated long-form upload. A span under 30 days is the count and the span, and there is no monthly rate. The median is of the unrounded gaps between known long-form uploads, rounded only for display. A gap that spans undated known long-form uploads is divided by the uploads it spans. Below 10 dated long-form videos, videos per month, the median gap, the weekday and the quarters say "Not measured", with the existing hint to set `YOUTUBE_API_KEY`. First upload and channel age stay under their own rules: one dated oldest long-form video is enough. Weekdays are listed Sunday-first as "seen in N of M". A quarter is a row when it has at least one dated long-form video. A calendar quarter with fewer than 3 dated long-form videos shows n/a for the rate, the gap and the weekday, and still shows the dated count. A gap that crosses a quarter boundary stays in the whole-history median and in neither quarter. The section says "Counts of public upload dates. Correlation, not cause." It carries no "Unbox estimate · not YouTube data" label and no provisional mark. A long-form dated livestream or premiere is counted as an upload. The HTML cadence figure is unchanged. It still needs 10 videos on its list with an exact date and at least 80% of that list dated, and it rounds each gap before the median. Its median can differ from the section. The section can be measured while the figure stays Not measured. When the figure is measured and the oldest long-form video has an exact date, the lead is "{wording} uploads since YYYY-MM" from that date. In the Vietnamese block the same lead is "Đăng {wording} từ YYYY-MM". When that video has no exact date, the lead is left out. The Markdown header gives the source, the long-form count and the median length. It does not carry a first-upload clause.

**Several channels.** `unbox-channel channel` takes up to 5 (repeat `--from <snapshot.json>`, or several channel arguments). Each channel is torn down on its own. With two or more, Markdown and JSON lead with one column per channel and a summary row "seen in N of M channels". A pattern is listed in that summary only when it passes that signal's own rule in at least 2 channels. A pattern on only one channel stays on that channel's own teardown. The same channel id given more than once is rejected after the inputs resolve, before comparison or any report is written: stderr says `The same channel was given more than once (<id>). Give each channel once.` and the command exits 2. Two channels that only share a display title still compare, and the column header names the channel id. One channel's Markdown, JSON and HTML are unchanged. Saved HTML is still one channel per file.

### R2. Channel breakdown

1. Unbox pre-selects 10 videos: the 5 most viewed in the last 12 months and the 5 newest, long-form only, without duplicates (on a duplicate, take the next one). The date used for the 12-month filter is exact with an API key; without a key it is read from the candidates' video pages.
2. Unbox prints the 10 videos it will read and the sources it will use, then starts without waiting (amended 2026-12-07; `--confirm` restores the pause). The user drops or swaps videos afterwards, with flags (`--drop 4`, `--add <video>`) or by telling the agent, and the breakdown runs again on the new set, reusing what the local cache already holds.
3. Unbox reads the 10 transcripts (R4, section 8), analyses each video and returns the breakdown (R3). Each pattern says "seen in N of 10".
4. **Go deeper:** `--more 10` adds the next 10 videos (next top in 12 months, then next newest). The only limit is the spacing of requests so that YouTube does not block them.

### R3. Breakdown: keep, change to stand apart, what not to copy

Every line has a count and evidence videos.

**Keep (the system worth learning).** Shared traits, not specific objects. Each line carries a **recurrence level** computed from its count: high (seen in at least 80% of readable videos), medium (65–79%), low (50–64%). The levels are proposed, marked "provisional" until calibration, and always printed next to "seen in N of M"; a pattern below 50% is not shown (section 9). Evidence may include a short quote with its timestamp (principle 8). Right: "Main question stated before 0:35, seen in 8 of 10 videos · recurrence high (provisional)"; "Narration 160–190 words per minute, seen in 9 of 10"; "Late turn at 77–84% of runtime, seen in 7 of 10"; "Titles address the viewer ('you'), seen in 6 of 10, and in 4 of 5 top videos vs 2 of 5 newest". Wrong: "Use the title 'Why You Wake Up at 3AM'".

Policy basis: YouTube's page says content is eligible when intros and outros are similar but most of the content differs; when the format is similar (series, reviews) but each video has its own focus; and when there is an original angle on a popular format or trend.

**Change to stand apart (what would make you a copy).**

| Kind | How it is found | Label | Policy and official example | Evidence level |
| --- | --- | --- | --- | --- |
| The reference channel's own title frame (word sequence that repeats once topic words are masked) | Code | measured | Generic or Repetitive Content; titles are among what reviewers look at | Creators' reports; no official example names it |
| Script skeleton (beat order, type of ending) repeated in most videos | Code counts the positions of beats labelled by the agent | measured + judgment | Generic or Repetitive Content: similar videos with minimal variation; compare with the "similar format, own focus" example | Official example |
| Emotional premise repeated: same situation, same outcome | Agent labels the premise of each video; code counts | judgment, with counts | Generic or Repetitive (same situation, same outcome); Unsatisfying or Off-putting (emotionally manipulative templates) | Official example |
| A trend or format many channels already do, with no own angle | Agent, based on how many studied channels share the pattern | judgment | Unsatisfying or Off-putting; allowed example: an original angle on a trend | Official example |
| Reading out material you did not write (Reddit, news, Wikipedia) | Agent | judgment | Reused content | Official example |
| Thumbnail family used across most videos | Code, perceptual hash | measured | Generic or Repetitive Content; thumbnails are among what reviewers look at | Creators' reports |

**What not to copy (the reference channel's signature).** Kept apart from "Change": these are not patterns to vary but elements that belong to the reference channel and identify it. The report lists each one found, with where it appears; none is ever offered as something to reuse.

| Signature element | How it is found | Label | Policy and official example | Evidence level |
| --- | --- | --- | --- | --- |
| Catchphrases, opening and closing lines repeated verbatim across its videos | Code, shared 5-word sequences between transcripts | measured | Generic or Repetitive Content; shared intros and outros are allowed only when they are your own | Official example |
| Series names and recurring segment names | Code, repeated named phrases in titles and transcripts | measured | Generic or Repetitive Content | Creators' reports |
| Characters, mascots, art style, logo, palette | Agent looks at thumbnails and preview frames; code counts | judgment | Impersonation (Community Guidelines) | Official example |
| Channel name and handle | Code, string comparison with the user's channel (`--mine`) | measured | Impersonation (Community Guidelines) | Official example |
| Distinctive thumbnail style or unique layout (a fixed frame, a split, a recurring badge) | Code, perceptual hash and layout traits; agent describes | measured + judgment | Generic or Repetitive Content; Impersonation when it suggests the same creator | Creators' reports |

Repeated lines are shown as evidence within the cap of principle 8 (one sentence of at most 25 words, with timestamp and video); the 5-word match is shown to identify the line, never as text to reuse.

Wording for "Change" and "What not to copy": "if your channel copies this, it will look like X", never that the reference channel breaks a rule or will be penalised. The policy map, with links to the official pages and the date they were read, is [docs/policy-map.md](policy-map.md).

**Saved.** A breakdown is saved as a JSON file on the user's machine (analysis results, public titles and measurements only, no transcripts) so that R5 can reuse it. On `main`, that file stores `longFormTitles` (every long-form title on the snapshot, not the selected ten) and the reported title traits (`titleTraitsMoreCommon`, or `titleTraitsNotMeasured` when top vs rest was not measured). A file without `longFormTitles` is refused by `diff`.

**Breakdown, on `breakdown` today** (in 0.3.0, since #91). On `main` since #119 the same run also takes one live channel and is the default command. `unbox-channel breakdown --from <snapshot.json>` prints the R1 Markdown as soon as the snapshot exists, then the selected list, then reads those videos' transcripts with the existing reader. After that walk, it reads those videos' public storyboard preview frames, unless the walk stopped on a refusal, then prints keep, change to stand apart, and what not to copy. A missing transcript that is not a refusal does not skip that read. The storyboard read is announced by the progress line `Read preview frames N of M`, where M is the size of the selection. Visual keep and change lines are counted from those frames. Editing pace is picture changes per minute, estimated from preview frames, a lower bound. Pace, brightness and contrast are not keep or change lines. Footage type, framing and what the text does are judgment, counted from labels the caller passes. A footage, framing or text-role label on at least half of the videos with a measured visual style is a keep line, kind judgment, with recurrence marked provisional until calibration. A framing label, or one dominant hue name, on at least half is a change line. The change line names Generic or Repetitive Content and creators' reports, and it has no recurrence level. Visual lines need at least 6 videos with a measured visual style, whatever the selection size. Below that they are not measured, and the sentence names the count and each video's status. Quotes on those lines stay empty. Visual style does not label characters, mascots, art style, logo or palette. With no signature labels, the line is `Not measured: characters, mascots, art style, logo and palette. No signature labels were supplied. Visual style does not label them.` Sheet bytes stay under `<cache dir>/frames/sheets/` for 7 days. The breakdown file holds numbers and labels, not the picture. `--confirm` prints the list and exits 0 before the transcript read and the storyboard read. Stderr says `Paused before reading transcripts. Run the same command without --confirm to read them.` Without `--confirm`, it prints the list and then reads. The readable floor is 6 readable transcripts, whatever the selection size. A transcript pattern's count is of readable videos. The shared check for short evidence quotes is on main after #94. The cap is one sentence of at most 25 words, at most 5 quotes per video, and quote words divided by transcript words at most 0.10; never two consecutive sections and never a full script. It is not a calibrated threshold. Breakdown quotes stay empty until a caller attaches one. Saved breakdown JSON has no quote text. The `video` command can attach a quote through `selectQuotes`. Breakdown quotes stay empty. `explain breakdown` prints that cap and still prints `Breakdown quotes stay empty until a caller attaches one`. A five-token window is not printed. When the floor is met, each distinct five-token window that occurs in at least two readable videos is its own line. Series names are not computed: `Not measured: series names. A named phrase is not defined.` Recurrence level is on keep lines only, and stays provisional until calibration. The JSON file is `<cache dir>/breakdowns/<channel id>.json` and contains no transcript and no image. It stores `longFormTitles` (every long-form title on the snapshot, not the selected ten) and the reported title traits (`titleTraitsMoreCommon`, or `titleTraitsNotMeasured` when top vs rest was not measured). The path is printed on stderr. `--json` prints the breakdown JSON to stdout. The R1 Markdown and the list go to stderr. The default command, a live channel, the opener and `break_down_channel` are in **One command, on the breakdown today** under R8. This command does not write the R4 video teardown, and it does not attach quote text. `breakdown --agent-labels <file.json>` passes the caller's script skeleton (`beatOrder`), emotional premise (`premise`), signature labels (`signature`) and keep flags. A keep flag may set `hook: true`. The same object is `agentLabels` on `break_down_channel`. A payload that is not that shape exits 2 before a snapshot is loaded, with one English sentence. `readsOut` and `layout` have no argument. The saved breakdown JSON does not gain a labels field. The chat summary is unchanged.

### R4. Video teardown

**Input.** A video link or ID; or a transcript the user pastes, or an `.srt`, `.vtt` or `.txt` file.

| Layer | Measured by code | Agent judgment |
| --- | --- | --- |
| Hook (first 30 seconds) | Words, questions, "you/your", numbers, second at which the main question is first asked; the hook line quoted within the cap (principle 8), with its timestamp | Opening technique (moment, paradox, promise) |
| Structure | Position of each beat as a share of runtime and as a timestamp; length of body and ending; whether there is a late turn; the opening line of a named beat may be quoted within the cap | Label the beats (opening, main question, body, turn, ending) |
| Pace | Words per minute per section; questions per 1,000 words; "you/your" per 1,000 words | No |
| Visual style | See R6: picture changes per minute, colour and brightness, share of frames with large on-screen text, all from public preview frames | Footage type, framing |
| Against the channel | Each number next to the median of the videos already broken down for the same channel (if any) | No |

Timestamps are needed: the transcript reader copied from Unslop must keep each segment's timestamp (Unslop currently drops them). Without timestamps (for example plain pasted text), positions are estimated from word counts and labelled "estimated from word count".

**Video teardown, on `video` today** (in 0.3.0, since #97). `unbox-channel video [<id or watch URL>] [--transcript <file|->] [--from <snapshot.json>] [--beats <file.json>] [--confirm] [--json]` measures one video's hook, structure and pace, then a visual style section from public storyboard preview frames. It takes one video id or watch URL, and at most one `--from`. The hook is the first 30 seconds. A segment counts when its start is strictly below 30, and the whole segment counts. A start of exactly 30, or a missing start, is outside. With no such segment and a known duration, the hook is a word-index cut labelled "estimated from word count". A question counts only when the whole sentence is inside that cut. With no timestamps and no duration, the hook is not measured. A question is a sentence that ends with `?`. You/your counts the words `you` and `your`. A number in the hook is a word that starts with a digit. Structure is the beats the caller named in `--beats`: opening, main question, body, turn and ending, one of each, in the caller's order. The main question's second is the read start of the beat named main question. The command does not choose which question that is. A beat with no read time is placed from its word index and labelled "estimated from word count". Pace is one row per kept beat: words per minute, questions per 1,000 words, and you/your per 1,000 words. Length is reported for body and ending. Words per minute need a measured length in seconds. A late turn stays not measured: `Not measured: late turn. No share is defined.` The turn's own share is still printed. Against the channel, each number sits next to the median of other videos of the same channel, only when at least 5 other videos have saved analysis results for that field. This video is not part of its own median. Below that floor, only this video's numbers. The 30 seconds and the floor of 5 are the numbers R4 and section 9 state. They are not a calibrated threshold, and there is no provisional mark. The median is a median of counts. It carries no "Unbox estimate · not YouTube data" label. Quotes come only from `selectQuotes`, within the principle 8 cap. An estimated second is not passed. With no video id, the counts are still computed and no quote is attached. Breakdown quotes stay empty. `explain breakdown` still prints `Breakdown quotes stay empty until a caller attaches one`. A transcript the user gives is measured even below 20 words. A fetched transcript under 20 words stays `Not measured: no narration.` `--confirm` skips the storyboard read. When a transcript fetch would run, `--confirm` prints the video id and the four transcript sources and exits 0 before the read. When the transcript is a file or paste, `--confirm` does not exit, and the storyboard read is still skipped. A file or paste is not a transcript fetch. When the command has a video id, the public storyboard preview frames are still read, unless `--confirm` skips that read, or the transcript walk stopped on a refusal. A missing transcript that is not a refusal does not skip that read. Saved number files are `<cache dir>/video-teardowns/<channel id>/<video id>.json`. They hold the video id, the channel id, the title when the command has one, and the numbers. They hold no transcript, no quote text and no image. They stay until the next run of that video overwrites them. The path is printed on stderr. `--json` prints the teardown JSON. The command does not write an HTML report. In 0.3.0, `teardown_video` is on the MCP server and returns the same JSON as `video --json`. A command status of 2 is an MCP error with that command's stderr. `--transcript -` is not a tool argument, because the MCP server's stdin is the protocol. A `.srt`, `.vtt` or `.txt` path is. This tool is in 0.3.0. Visual style is in this command, after those sections. It was not in 0.2.0. It is in this release. Editing pace is picture changes per minute, estimated from preview frames, a lower bound. Footage type, framing and what the text does are judgment, counted from labels the caller passes. Colour, brightness and large text are measured. When the stated interval is greater than 10 seconds, or any gap between consecutive kept frames is greater than 10 seconds, the whole visual style is not measured. The 10 seconds is the number section 9 proposes. It is not a calibrated threshold and it has no provisional mark. A video with no storyboard is not measured. With no video id, visual style is not measured. The storyboard read is announced by the progress line `Read preview frames 1 of 1`. Sheet bytes stay under `<cache dir>/frames/sheets/` for 7 days. A report holds numbers and labels, not the picture. `explain visual-style` prints how these numbers are computed. The breakdown is the default in 0.3.0. `explain video-teardown` prints how the hook, structure and pace numbers are computed. `breakdown` does not write this teardown.

### R5. Differentiation check (titles)

**Input.** One or more draft titles, and one or more saved breakdowns.

**Output.** For each title, three parts:

1. **Too close to an existing title.** The highest string similarity to any title of the channels broken down, as a percentage (Unbox's own measure, with its threshold printed), and the matching video as evidence; also whether the title uses the reference channel's own title frame (the same frame once topic words are masked) or a phrase saturated across several studied channels ("seen in 3 of 4 channels").
2. **Follows a measured pattern.** Which title traits more common among top videos (section 7, provisional) the draft has, with their counts ("seen in 4 of 5 top videos vs 6 of 22 others").
3. **Ways to stand apart.** 2–3 directions that keep the traits in part 2 and drop what part 1 found (the frame, the signature phrase, the matching wording), written as directions ("name the fault in your own words instead of the channel's frame"), never as a rewritten title.

When part 1 finds nothing: "No overlap found with the channels you broke down". Never "safe" or "original". For a deeper check of the user's own channel against repetition, the report points to Unslop (optional, a separate tool).

Checking a draft script against reference channels comes in a later version.

**Differentiation check, on `diff` today** (in 0.3.0, since #100). `unbox-channel diff --title "..." [--against <breakdown.json>] [--json]` checks one or more draft titles against saved breakdowns. Titles only. `--title` repeats, once per draft. `--against` repeats, once per breakdown JSON file. With no `--against`, the newest breakdown JSON in the cache, by modification time, is the whole set: that one file. The check reads those files and does not read YouTube. It opens with `Checked against local breakdown files. Nothing was read from YouTube.` It does not read a transcript. A file that is not a breakdown exits 2: `<file> is not an Unbox breakdown. Give a breakdown JSON file (the path is printed when a breakdown is saved).` The same channel id given more than once exits 2: `The same channel was given more than once (<id>). Give each channel once.` With no breakdown file, it exits 2: `No breakdown found. Run unbox-channel breakdown --from <snapshot.json> first, or give --against <breakdown.json>.` Similarity drops function words, then the percentage is `Math.round(100 * lcs / max length)`: the longest common subsequence divided by the longer token list, times 100, rounded. When the longer list is empty, the percentage is 0. The percentage line is printed only at or above 70. The threshold is marked provisional until calibration (#17). The evidence title is a separate line, and the percentage line does not repeat that title. A saved breakdown stores `longFormTitles` and the reported title traits (`titleTraitsMoreCommon`, or `titleTraitsNotMeasured` when top vs rest was not measured). `longFormTitles` is every long-form title on the snapshot: a known length over 180 seconds, or an unknown duration. A known length of 180 seconds or less is left out. Each stored title is the video id and the title. The selected ten are not that list, and they are not a fallback. A file without `longFormTitles` exits 2: `<file> has no long-form titles. Run breakdown again so the saved file includes them.` A title frame is any frame the title-forms rules already report: at least 3 titles and at least 15% of that breakdown's long-form titles. The draft matches when its masked main part equals the pattern. A frame below the 30% change line still counts. Evidence lists every video in that frame, in title-list order. A phrase is that frame on at least two breakdowns. One breakdown never produces a phrase line. The phrase line adds the channel count and does not replace the per-channel frame lines. Frame lines and phrase lines do not gain a provisional mark. Part 2 copies each matching trait's counts from that channel. It does not add counts across channels. A matching trait stays provisional. When a trait line is printed, the part carries "Unbox estimate · not YouTube data" once. When `titleTraitsMoreCommon` is absent, the line is `Not measured: title traits more common among top videos are not in this breakdown (<channel id>).` The stored `titleTraitsNotMeasured` sentence is not printed. When every stored list is empty, the line is `No trait is clearly more common among top videos.` When stored traits exist and the draft matches none of them, the line is `No clear pattern.` When nothing in the first part is found, that part is exactly `No overlap found with the channels you broke down`. The command writes no directions. When the first part found something, or a trait matches, and none were supplied, it says `Not measured: directions. An agent writes 2 or 3, and this command does not.` When the first part is that no-overlap sentence and no trait matches, the directions section is omitted. The check ends with `For a deeper check of your own channel against repetition, Unslop is a separate tool.` `--json` prints the check JSON. The command does not write an HTML report. In 0.3.0, `check_differentiation` is on the MCP server and returns the same JSON as `diff --json`. A command status of 2 is an MCP error with that command's stderr. This tool is in 0.3.0. The breakdown is the default in 0.3.0. `explain` lists `diff` after `video-teardown`. `explain diff` prints how the check is computed. A draft script is not checked.

### R6. Visual style

"Visual style" is the report's term for how a video looks, as far as public preview frames can show it. It is a section of the video teardown (R4) and a group of lines in the breakdown (R3: "seen in N of M"), compared with the channel's usual videos. Source: the public storyboard sheets YouTube serves for the player's seek bar (small frames a few seconds apart). No video or audio is downloaded; frames are cached on the user's machine for 7 days (principle 8); no report contains an image.

| Part | Measured by code (`measured`) | Agent judgment (`judgment`) |
| --- | --- | --- |
| Editing pace | Picture changes per minute, from changes between consecutive preview frames; per section of the video (hook, body, ending) | No |
| Footage type | No | Share of frames that look like stock footage, animation or illustration, AI-generated images, screen recording, talking head, maps or text cards; the agent looks at a few frames in memory and labels them, code counts |
| Framing | No | Close-up, wide shot or layout (split screen, picture-in-picture, full-screen text) |
| On-screen text | Share of frames with large text (code, from contrast and edge patterns) | What the text does (title card, caption, label) |
| Colour and brightness | Dominant colours, brightness and contrast per section; share of near-black frames | No |
| Against the channel | Each number next to the median of the channel's videos already analysed | No |

Wording: preview frames are a few seconds apart, so editing pace is labelled "estimated from preview frames" and is a lower bound (a change faster than the frame interval is not seen). Footage type and framing are judgment and say so; "AI-generated" is a look, never a claim about how the video was made. A visual pattern can be a "keep" line (for example "text card at each section start, seen in 7 of 9") or a "change" line (a reused layout or colour scheme, compared with Generic or Repetitive Content, evidence level "creators' reports"). When a video has no storyboard, or its frames are more than 10 seconds apart (proposed), its visual style is "Not measured" with the reason.

**Visual style, on `video` and `breakdown` today** (in 0.3.0, since #104). `video` prints a Visual style section after hook, structure and pace. `breakdown` prints visual keep and change lines from the same measurements. Both read public storyboard preview frames. Editing pace is picture changes per minute, estimated from preview frames, a lower bound. Footage type, framing and what the text does are judgment, counted from labels the caller passes. Colour, brightness, contrast and large text are measured. The 10-second gate is the number section 9 proposes. It is not a calibrated threshold and it has no provisional mark. Visual lines need at least 6 videos with a measured visual style, whatever the selection size. A keep line carries recurrence marked provisional. A change line names Generic or Repetitive Content and creators' reports, and it has no recurrence level. Pace, brightness and contrast are not keep or change lines. Visual style does not label characters, mascots, art style, logo or palette. Sheet bytes stay under `<cache dir>/frames/sheets/` for 7 days. Reports hold numbers and labels, not the picture. `--confirm` skips the storyboard read. A file or paste is not a transcript fetch. When the command has a video id, the public storyboard is still read unless `--confirm` skips that read or the transcript walk stopped on a refusal. `explain` lists `visual-style` after `diff`. `explain visual-style` prints how these numbers are computed.

### R7. Next video ideas

The report ends the breakdown with up to 3 ideas for the user's next video. Each idea is a direction, not a finished title or script, built only from lines the report already measured:

- **Topic:** a topic group (R1) or a theme from viewers' comments (R10) that is more common among top videos (provisional), with its numbers ("4 videos, median 2.1× the usual level"). A topic is always a group measured over several videos, never the subject of one reference video.
- **Title angle:** a title trait that is more common among top videos (section 7, provisional), described as a trait ("a hands-on job named in the first words"), never as a title to fill in.
- **Hook type:** an opening technique seen in the breakdown, with its "seen in N of M" and recurrence level.
- **Stand apart:** the "change" line and the "What not to copy" items the idea must avoid, printed with every idea, and, with `--mine`, what in the user's channel already differs.

Rules: each idea points to at least one "keep" line or top-vs-rest result, matches no "change" line and no "What not to copy" item, and is withheld when it would match the subject or title of a single reference video (the R7 spec shows such a case); the sentence is a direction, with no title, script or opening line; the agent writes the sentence (judgment), code picks the evidence and checks both rules; the evidence and its counts are printed under the idea. Wording: "Videos on X sit above this channel's usual level more often (3 of 4)", never "this will get views". Every figure relative to the usual level carries "Unbox estimate · not YouTube data" (principle 4). No data from paid services. When no topic or trait passes its minimum, the part says "No idea with enough evidence" and points to what would add evidence (more channels, `--more 10`).

### R8. Report experience and sharing

**One command, on the breakdown today** (in 0.3.0, since #119). In 0.3.0. Known command words, checked before a channel is parsed: `channel`, `breakdown`, `video`, `diff`, `share`, `explain`, `mcp`, `setup`. A run whose first word is not one of those, and that has a channel or `--from`, is the breakdown. A run with no command and no channel prints help and exits 2. The default and the named `breakdown` are one run: one channel, or one `--from` snapshot. A second channel exits 2 (`The breakdown takes one channel. A second channel was given, and nothing was read.`) and nothing is read. A live ref and `--from` together exits 2 and nothing is read. `channel` stays R1, up to 5 channels, and does not open a browser.

Every breakdown run checks Node and Chrome before the snapshot is loaded or fetched. A pass is silent. Node below 22 exits 2 before a read. A missing Chrome prints one line and the run continues. `setup` checks Node, Chrome, and whether `YOUTUBE_API_KEY` is set, then exits. It prints `YouTube: not checked here. A run with a channel checks it on the first read.` It does not contact YouTube. The key's value is never printed. A channel argument, or `--from`, exits 2 and nothing is read. A block is one English sentence on stderr and exit 2. There is no prompt. The Run requirement below says the run asks when something blocks. On `main`, that ask is this sentence, not a prompt, and YouTube is checked on the first channel read, not by `setup`.

The R1 Markdown prints as soon as the snapshot exists, then the selection list. There is no clock and no timeout. `--confirm` pauses before transcripts, writes no HTML, and opens nothing. Progress is `Read transcript K of M. About N transcript reads left.` N counts selected videos from the current one through the last that a file on the snapshot or the 7-day transcript cache does not already serve. The HTML report is written. It opens unless `--no-open`, `--json`, or the opener fails. `--json` writes the file, prints `Report: <path>` on stderr, and does not open. A failed opener still exits 0 and leaves the file. The opened file contains the breakdown keep and change lines. A line with no Vietnamese sentence keeps its English text in the Vietnamese block. The count is copied from `seen` and `of` and shown once beside the phrase.

In 0.3.0, `--format chat` prints the fixed English chat summary on stdout when that run finishes. The only accepted value is `chat`. Any other value, and `--format chat` with `--json`, exits 2 before a read. `channel`, `video`, `diff`, `share`, `explain`, `setup` and `mcp` reject the flag. The channel teardown, the selection list, the transcript sources and the two progress lines go to stderr. `--confirm` does not print the summary and does not write the card. A finished run that produces the summary writes the share-card PNG beside the report JSON, with no angle and the name hidden, and prints `Card: <path>`. A breakdown without `--format chat` does not write a PNG. The summary starts with the one-channel header the HTML report already shows, so the text names the channel. The share card still hides the name. The summary includes next video ideas. When there is no idea, the text starts with `No idea with enough evidence`. It does not include the `--mine` column or viewer comment themes. The HTML report still does not show next video ideas or the `--mine` column. The summary is English only, including when `--lang vi` is set. This is in 0.3.0. `break_down_channel` returns that summary, writes the HTML report and the share-card PNG, sends the two progress lines as progress notifications, and does not open a browser. The tool result is that Markdown, and it also carries the PNG as an image. It does not return the breakdown JSON. `teardown_channel` stays JSON. The chat summary is not a separate MCP tool. In 0.3.0, `teardown_video` and `check_differentiation` are on the server. Markdown is the summary on every surface. No MCP App widget was added. The skill `channel-breakdown` returns the summary unchanged.

**Run.** One command or one sentence: `npx unbox-channel <channel...>` (a handle, channel ID or pasted link; the default command is the breakdown) or, in an agent, a sentence with the channel. The first run checks the machine by itself (Node, Chrome for locked caption tracks, YouTube reachable, API key optional) and asks only when something blocks the run. The report fills in step by step: channel-level parts (R1: cadence, top and newest, ratios, title forms, topic groups) within about a minute; transcript and preview-frame parts (R3, R4, R6) as they are read, with progress ("Read transcript 4 of 10") and an estimate of the requests left; parts across channels last. These timings are estimates, to be checked in the first live run.

**Several channels: how they are analysed.** Each channel is first analysed on its own, against its own usual level and its own videos. Only then are channels put together: a pattern is reported as "seen in N of M channels" when it passes its own rule in each of those channels. A signature element found in only one channel goes to "What not to copy" for that channel; it is never averaged into a niche pattern. When done, the HTML report opens in the browser (`--no-open` to skip); an agent shows the chat summary (below) with the path to the report. On `main`, that open is the one-channel breakdown above. `channel` compares up to 5 and does not open a browser. In 0.3.0, an agent shows the chat summary described below. It is in 0.3.0.

**First screen (summary).**

- A headline sentence chosen by code from fixed templates, built from the strongest measured result (for example "2 of the 3 videos furthest above this channel's usual level build something from parts"). Correlation wording only; the template list is in the R8 spec and tested.
- Up to four key figures (cadence, usual level, highest ratio, transcripts read), each from R1–R3. The transcripts-read figure's big text is "N of M" and its small text is "transcripts read for the breakdown". It does not carry "Unbox estimate · not YouTube data". When no transcript was read, that figure is the not-measured stand-in "transcripts read not measured". When R1 finds an inflection point, it leads the summary: where the usual level rose and stayed, and what changed in cadence, length, title forms and topic groups around it ("before: 9 of 20 videos …, after: 14 of 18"), as correlation, never cause, labelled "Unbox estimate · not YouTube data" like every figure relative to the usual level; otherwise "No clear inflection".
- The upload timeline: views of each video against the channel's usual level, with videos at or above the outperformer ratio marked "(provisional)". The key figures and the timeline that rest on the usual level carry the label "Unbox estimate · not YouTube data".
- Three columns: up to 3 **Keep** lines, up to 3 **Change** lines, each with "seen in N of M" and its recurrence level, and up to 3 **Do this next** actions. Actions are Unbox commands (check a draft title, tear down a named video, add channels, compare with your channel, unlock a "Not measured"), never a title, script or topic written for the user.

**Evidence in one click.** Each line opens its videos, timestamps and short quotes (within the cap of principle 8); in the HTML report a timestamp links to the public video at that second.

**How to unlock.** Every "Not measured" states its reason and, when there is one, the action that would measure it (an API key, a transcript file, more channels, waiting for videos to pass 28 days). "Nothing for you to do" when only calibration can change it.

**Share card.** `unbox share` (or the button in the HTML report) makes a 1200×630 image and a text version about what the user learned: up to 3 Keep lines, up to 3 Change lines, each with its count, and the user's own angle in one line they type. Rules:

- The reference channel's name is hidden by default ("a channel in my niche"); the user may show it.
- No views, ratios, outperformer labels or other numbers about the reference channel's performance; no ranking; no comparison of channels by success.
- The card carries "Counts from public data · patterns, not causes · not a rating of any channel".

The card is an image Unbox draws itself from text and counts; it holds no YouTube frame or thumbnail. The full report stays on the user's machine; `--html <file>` exports it only when the user asks.

**In an agent chat.** Inside an agent, the summary is an output of Unbox, not text the agent writes freely. The MCP tools return, and the CLI prints with `--format chat`, a fixed **chat summary**:
- the headline;
- up to 4 key figures, copied from the report, the fourth being transcripts read;
- up to 3 next video ideas (R7) with their evidence;
- up to 3 Keep lines, each with "seen in N of M" and the recurrence already in the line, and up to 3 What not to copy lines, each with "seen in N of M" and the policy evidence level already stored on the line;
- 1 Change line, with that same policy evidence level. No recurrence level is added to the Change line or to What not to copy;
- the path or link to the full HTML report and to the share card;
- 1 "Not measured" line;
- up to 4 follow-ups, which are Unbox commands, as in "Do this next", and fewer when fewer of those commands apply. The summary does not invent a command.

The agent may write sentences around the summary. It never changes a number or adds one. The rules of the report apply unchanged: correlation wording, "Unbox estimate · not YouTube data", "(provisional)" marks and the share card rules. In 0.3.0, `break_down_channel` returns that summary. `teardown_channel` stays JSON. The summary starts with the one-channel header the HTML report already shows. When there is no idea, the text starts with `No idea with enough evidence`. The summary is English only, including when `--lang vi` is set. The table below is the format proposed before the chat-summary check:

| Surface | While running | Summary | Full report and share card |
| --- | --- | --- | --- |
| Terminal agents (Claude Code, Codex CLI) | Progress lines updated in place, with time so far | One screen of text | HTML opens by itself; share card saved as PNG, path printed |
| Chat apps through MCP (Claude desktop, claude.ai) | A tool status line with counts | An interactive card where the app shows MCP Apps results; otherwise the same content as Markdown with a small table | Button or link to the HTML file; share card shown as an image in the chat |
| Editor agents (Cursor, Codex in an IDE) | Tool status, then the summary | Markdown with a table | HTML, JSON and PNG saved in the project |

In 0.3.0, Markdown is the summary on every surface. No MCP App widget was added. Progress stays the two lines already printed, `Read transcript K of M. About N transcript reads left.` and `Read preview frames N of M`, with no duration. `break_down_channel` sends those lines as progress notifications. The HTML file, the report JSON and the share-card PNG stay in the cache unless the user passed `--html`. A breakdown without `--format chat` does not write a PNG. The summary is in 0.3.0.

**Report order.** Summary (with the inflection point and, with several channels, the patterns they share) → Next video ideas (R7) → What to learn (Keep) → Change to stand apart → What not to copy → Evidence → Video teardown, including Visual style (R6) → Title check (R5) → Not measured: a few lines at the end, each with its reason and how to unlock it.

**Several channels.** With one reference channel, the summary says that its patterns are that channel's style and suggests adding 2–4 channels of the same niche; with several, the summary leads with patterns "seen in N of M channels" (R1). On `channel` today, that lead-in is the Markdown and JSON for two or more channels. One channel's Markdown, JSON and HTML are unchanged, so they do not include that suggestion. Saved HTML is still one channel per file and does not hold the side-by-side table.

**HTML language.** On `channel` today, the saved HTML report is one self-contained file with no script. It holds an English block and a Vietnamese block. Two controls, labelled English and Tiếng Việt, choose which block is visible. `--lang en|vi` sets which control is checked when the file opens; the default is `en`. Any other value prints an English error on stderr (`--lang must be en or vi, got "<value>".`), the command exits 2, and no report is written. `<html lang>` stays `en`. The Vietnamese block is `lang="vi"`. Unbox's own sentences in that block are in Vietnamese, except the upload-cadence evidence and the limits lines that have no Vietnamese wording. Channel names, video titles, topic keywords and title-frame patterns stay as published. Counts, dates and ratios use the same digits in both languages (`12,000`, `YYYY-MM-DD`, `5.2×`). Commands, flags, paths and the tokens `outperformer`, `(provisional)`, `Not measured` and `Unbox estimate · not YouTube data` stay in English. The English block's Evidence section is the English Markdown. The Vietnamese block shows that evidence under Bằng chứng. It does not include the rest of that English Markdown. Its cadence part is the English section, under the heading Nhịp đăng. Limits and Giới hạn add an English Not measured sentence from this section only when some video that is not a known Short has no exact date. When every such video has an exact date, that sentence is absent, even when fewer than 10 long-form videos have an exact date. When a video lacks a date and the first upload is not measured, the sentence is that first-upload reason: "Not measured: the oldest long-form video has no exact date…" when the oldest known long-form video has no exact date, or "Not measured: no long-form videos." when there is no known long-form video. When a video lacks a date, the oldest known long-form video has an exact date, and cadence is not measured, the sentence is the cadence Not measured sentence. When that oldest video has an exact date and cadence is measured, no such sentence is added, even if another video has no exact date. Whenever the channel has a known long-form video, Giới hạn also shows this English sentence: "Livestreams and premieres are not told apart. One that is long-form and dated is counted as an upload." The usual-level sentence about a premiere's first days stays Vietnamese. The cadence key figure's wording is translated. The column headings there are Giữ lại, Thay đổi để khác biệt and Làm tiếp theo. The `not-english` line still means the titles are not English. Markdown printed by `channel`, the JSON report, the share card, the chat summary and `explain` stay English. The chat summary stays English when `--lang vi` is set. With several channels, each HTML file is still one channel and still holds both languages, and the same `--lang` is checked on each file. The saved path is unchanged: one file, with no second file and no `-vi` suffix. This is the report asked for on 2026-12-08 (#77) and on `channel` since #80. On the breakdown since #119, the same file also contains the breakdown keep and change lines. A line with no Vietnamese sentence keeps its English text in the Vietnamese block. The count is copied from `seen` and `of` and shown once beside the phrase.

### R9. Your channel next to the reference

`--mine <channel>` adds the user's own channel as a column next to the reference channels, using the same measured signals (cadence, length, title traits and frames, and, when its transcripts are read, openings, beat order and late turn). Each row says, for the user's channel, whether it **matches a pattern listed under Change** (inside the reference channel's range), **matches a pattern listed under Keep** (inside the range) or **differs**, with the reference pattern's "seen in N of M" and recurrence level shown next to each row. It never scores the user's channel or predicts its views. Minimum: 5 long-form videos of the user's channel; below that, "Not measured".

### R10. Viewer comment themes

From the public comments of the channel's videos (most relevant first, no author names), code groups comments by shared keywords and counts, for top videos (section 7) and the others: how many comments and videos each theme appears in, and whether it is more common among top videos (the same test as section 7; provisional until calibration). The agent names each theme (judgment), for example "asks for a follow-up", "shares the same fault at home", "corrects a step". The report shows themes with counts and up to 2 short excerpts per theme, each at most 10 consecutive words, with the video it comes from. Comment text stays on the user's machine (cached for 3 days, as the reader does today) and never goes into a report beyond those excerpts. Below the minimum (section 9), "Not measured". Comments are what some viewers wrote, not the audience: the report says so.

### R11. Thumbnail patterns: top videos vs the rest

From the public thumbnails, code measures for each video: thumbnail family (perceptual hash, R3), brightness and contrast, dominant colours, share of the image with large text, and the share of the picture taken by its largest shape. The agent labels what is shown (a face, a product, a before/after split, a map, an arrow or circle) as judgment, and code counts it. Each trait is compared between top videos and the rest with the rule of section 7 ("more common among top videos", provisional until calibration: at least 3 top videos, 20 points of difference, permutation test), and the report prints how many traits were tried. A thumbnail family used across most videos is also a "change" line (R3). Thumbnails are read, measured and cached locally; no report contains a thumbnail image.

### R12. Chrome extension

The maintainer decided on 2026-12-16 that Unbox gets a Chrome extension, and the same day decided that it works the way the published Unslop extension works. It is not part of v0.1. Built. Not published yet.

Earlier specs left a browser extension out of their own scope. Those specs stay as they are. This requirement covers the extension only. It does not reopen them. It does not change the CLI, the MCP server, the skills or the plugin. The CLI's hidden Chrome transcript reader stays as it is.

The extension is another way to ask for a report the engine already computes. The engine is bundled into the extension, so no CLI is needed. The functions are the same pure functions the CLI and the MCP server already call: a snapshot in, numbers and evidence out (principles 1 and 2, G2). The extension adds no signal, no threshold and no number. It never produces a number of its own. A judgment line stays marked judgment. For the same data, the report matches the CLI.

**Where it runs.** On the creator's machine. Nothing is uploaded. There is no account and no telemetry (G6).

**How it is opened.** A toolbar button opens a side panel. The service worker only opens that panel. It does not start a run. The creator asks for the run from the panel.

**Input.** One public channel, in a form the default breakdown already accepts: an `@handle`, a channel ID (`UC…`), a channel link, or a link to one of its videos. On a YouTube channel page or a video page, the page supplies that one channel. Otherwise the creator types it. A second channel is refused with the sentence that command already prints (`The breakdown takes one channel. A second channel was given, and nothing was read.`) and nothing is read. Long-form only. Shorts stay out.

**What the creator sees.** The report in the panel, in English or Vietnamese. **Open full report** opens the same HTML, built in the extension, that `breakdown --from` writes for the same data. No CLI is called. **.md** and **.json** download that report. Markdown and JSON stay English, as they do on the CLI. The HTML file is the one the default breakdown already writes: the headline, the key figures, the timeline, Keep, Change to stand apart, Do this next, the evidence, and Not measured, in English and Vietnamese. `--lang` still chooses which block is checked when that file opens. The extension adds no line, no column and no figure. The file includes the next video ideas section the breakdown HTML already writes, because those lines are the engine's. The `--mine` column stays out of that file. What not to copy stays in the breakdown text and the breakdown JSON, and it is not added as a column.

Every count is the engine's count, "seen in N of M". A label or level shown before calibration stays "provisional", next to the count. A figure relative to the usual level still carries "Unbox estimate · not YouTube data". Below a minimum, the line is still "Not measured", with the engine's reason. When no pattern passes, the report still says "No clear pattern". Wording stays correlation. The extension does not predict views, revenue or RPM, and it has no viral score.

The extension says what it will read before it reads it, and it reads only because the creator asked for this run (principle 9). It does not scan in the background and it has no schedule. Before transcripts are read, the breakdown still names the videos it will read, as it does today. Progress stays the two lines the breakdown already prints: `Read transcript K of M. About N transcript reads left.` and `Read preview frames N of M`. The tab reader adds `Reading transcripts: K of M (opens each video in a background tab)`. Those lines print no duration and no estimate of how long the run will take. The tab reader still waits at most 12 s for the transcript button and 20 s for the reply. Requests stay 500 ms apart, and transcript tabs stay at least 1.5 s apart. Those waits are not printed.

**Reads.** The page reads are the reads the breakdown already does, from the creator's browser. YouTube refuses the continuation POSTs (`/youtubei/v1/browse` and `/youtubei/v1/next`, exact paths) when they come from an extension page. A small content script on `https://www.youtube.com/*` relays those two, and only those two. It sends no cookies (`credentials: "omit"`) and sets no header other than `content-type`. Nothing is rewritten. Those are the continuation reads the breakdown already makes. They are not a new request. GET reads stay direct. No video or audio is downloaded. The extension does not sign in, fake a token, or rotate proxies (section 11). A YouTube refusal stops the read and says so. Nothing is retried. When the run stops before a snapshot exists, the sentence is the one the breakdown already prints: `YouTube stopped answering (<message>). Nothing was retried.` When no youtube.com tab can relay, the run says `Open any youtube.com page so the extension can read the channel's history and comments.` When a youtube.com tab is open but has no relay yet, it says `Reload the YouTube tab once, then check again.`

**Transcripts.** The extension's tab reader is its own transcript path (section 8). It does not use the CLI's hidden Chrome reader, and it does not change that reader. For each video the breakdown already selects, the extension opens `https://www.youtube.com/watch?v=<id>&hl=en` in a background tab, mutes it, pauses the video, reads the page's own "Show transcript" panel, then closes the tab. One tab at a time, at least 1.5 s apart. The tab never takes focus, and it is closed even when the read fails or the creator stops the run. A missing reply, a failed message, or a wait past 20 s is not read. It is not "no captions". A page that is ready and has no transcript button is "no captions", as on the CLI. A consent or verification page stops the remaining reads. When the creator is signed in to YouTube, that tab uses the browser's session, as when they open the video themselves, and it can add the video to watch history or count a view. The panel and the options page say that in one line. The extension's own requests still send no cookies. The extension never reads cookies or account data, and it sends nothing from the tab other than the transcript lines.

**What is kept.** What is read stays on the machine, for the durations in section 11, in the extension's local storage. An optional YouTube Data API key can be saved there. It is sent only to `www.googleapis.com`, and only when it is set. With no key, that host is not contacted. **Clear data** empties the key, the saved report and the cache. A run that was in progress when Clear data is pressed does not write its report afterwards. The report still holds no image read from YouTube. A quote stays within principle 8. Nothing is uploaded.

**Permissions.** `storage` and `sidePanel` only. Host permissions: `https://www.youtube.com/*`, `https://youtu.be/*`, `https://i.ytimg.com/*`, and `https://www.googleapis.com/*`. `www.googleapis.com` is contacted only when a key is set. No `tabs`, `history`, `cookies`, `webRequest`, `webNavigation`, `privacy`, `scripting`, `declarativeNetRequest`, or `declarativeNetRequestWithHostAccess`. Opening, muting, messaging and closing the transcript tab needs none of those. The extension posts nothing and edits nothing on YouTube (principle 11). It does not change a video's title, description or comments. A signed-in transcript tab can add that video to watch history or count a view, as when the creator opens it. The maintainer accepted that with this transcript path. The panel and the options page say so in one line.

**Published.** On the Chrome Web Store.

**First version.** That one-channel breakdown, asked for from the side panel. The CLI, the MCP server, the skills and the plugin remain the way to do everything else.

**Not in this version.**

- `watch` (section 14 item 11, issue #30). No background scan, no schedule, and no report of what is new since the last run (item 15).
- A new signal, a new threshold, a new label, or a new computation. `explain` gains nothing.
- Selection controls. `--drop`, `--add`, `--more` and `--confirm` stay flags on the CLI. The breakdown's own selection, the 5 and the 5, still applies when it runs.
- Several channels in one view. `channel` already compares up to 5 and does not open a browser.
- A video HTML report. `video` already measures one video and writes no HTML report.
- A title check, `--mine`, viewer comment themes, and a share action added by the extension. `diff` and `share` stay commands. The HTML file is the file the breakdown writes, including only what that file already contains.
- Other browsers.
- A title, a script or a thumbnail written for the creator. A public ranking. A rating of another channel's policy risk.

**Decisions.** Closed by the maintainer on 2026-12-16. A spec records them. It does not leave them open.

1. The analysis runs on the creator's machine. Nothing is uploaded.
2. The engine is bundled. No CLI is needed.
3. On a YouTube channel or video page, the page supplies the one channel. Otherwise the creator types it.
4. Permissions are `storage` and `sidePanel`, plus the host permissions above. `www.googleapis.com` is contacted only when a key is set.
5. It is published on the Chrome Web Store.
6. The CLI's hidden Chrome transcript reader is left as it is.
7. Transcripts are read in a muted, paused background tab, one video at a time, from the page's own "Show transcript" panel, then the tab is closed.
8. The report is shown in the panel. Open full report opens the same HTML, built in the extension, that `breakdown --from` writes for the same data. .md and .json can be downloaded. English or Vietnamese in the panel and in that HTML file.

**Acceptance.** The extension is acceptable when all of the following hold. This section adds no test. The tests come with the spec.

| # | Bar |
| --- | --- |
| 1 | On a fictional snapshot the breakdown already accepts, the HTML built in the extension equals the HTML `breakdown --from` writes for that snapshot, with no `--mine`. That string includes the next video ideas section. The panel's Markdown and JSON equal the CLI's for the same snapshot. Same numbers, same "seen in N of M", same Not measured sentences, same provisional marks, same "Unbox estimate · not YouTube data" labels. No line the engine did not produce. |
| 2 | Below a minimum, the part stays "Not measured" with the engine's reason. A pattern that does not pass stays quiet, including "No clear pattern". |
| 3 | A page the existing cache already serves is not read again. Durations stay those in section 11. Nothing from a read is uploaded. A report still contains no image read from YouTube and no quote over the principle 8 cap. |
| 4 | A run contacts only `www.youtube.com`, `youtu.be`, `i.ytimg.com`, and `www.googleapis.com` when a key is set, and only after the creator asks. There is no telemetry. A refusal stops the read and nothing is retried. When the run stops before a snapshot exists, the sentence is `YouTube stopped answering (<message>). Nothing was retried.` |
| 5 | There is no `watch`, no schedule, and no read the creator did not ask for. The extension posts nothing and edits nothing on YouTube. A signed-in transcript tab can add a watch-history entry or a view, and the panel says so. It does not analyse Shorts. |

### Surfaces (proposed names)

| Surface | What it is |
| --- | --- |
| CLI | `npx unbox-channel <channel...>` (the default: breakdown, R2, R3, R8; `--mine <channel>` for R9), `channel <channel...>` (R1: up to 5, repeat `--from` or several arguments; with two or more, Markdown and JSON lead with one column per channel and "seen in N of M channels"; a pattern is listed only when it passes in at least 2 channels; a repeated channel id is rejected; one channel is unchanged; saved HTML is one channel per file, and that file holds English and Vietnamese; `--lang en|vi` sets which is checked when the file opens, default `en`, and any other value exits 2 and writes no report; Markdown, JSON, the share card and `explain` stay English), `video [<id or watch URL>] [--transcript <file|->] [--from <snapshot.json>] [--beats <file.json>] [--confirm] [--json]` (R4; on main this measures hook, structure, pace and visual style from public preview frames, writes no HTML report, and is not the default. In 0.3.0, `teardown_video` is on the MCP server and returns the same JSON as this command with `--json`. `--transcript -` is not a tool argument, because the MCP server's stdin is the protocol. A `.srt`, `.vtt` or `.txt` path is. That tool is in 0.3.0), `diff --title "..." [--against <breakdown.json>] [--json]` (R5; on main this checks draft titles against saved breakdowns, titles only; with no `--against`, the newest breakdown JSON in the cache is the only file used; the percentage line is printed only at or above 70, provisional until calibration (#17); the command writes no directions, does not read YouTube, writes no HTML report. In 0.3.0, `check_differentiation` is on the MCP server and returns the same JSON as this command with `--json`. That tool is in 0.3.0), `share` (R8), `explain [signal]` (prints how each signal is computed and the thresholds it uses), `setup` (optional; in 0.3.0 it checks Node, Chrome and whether `YOUTUBE_API_KEY` is set, and it does not contact YouTube). In 0.3.0 the default breakdown takes one channel or one `--from`, writes the HTML report and opens it. `channel` does not open a browser. In 0.3.0, `--format chat` on that breakdown prints the chat summary. It is in 0.3.0 |
| MCP server | `npx -y unbox-channel mcp`. Tools: `teardown_channel`, `break_down_channel`, `teardown_video`, `check_differentiation`, `explain_signal`. In 0.3.0, the server exposes five read-only tools: `break_down_channel`, `teardown_channel`, `explain_signal`, `teardown_video` and `check_differentiation`. `break_down_channel` returns the chat summary, writes the HTML file and the share-card PNG, sends the two progress lines as progress notifications, and does not open a browser. `confirm` returns the pause sentence and writes no card. `teardown_channel` stays JSON and does not write that file. The chat summary is not a separate MCP tool. `teardown_video` returns the same JSON as `unbox-channel video ... --json`. A command status of 2 is an MCP error with that command's stderr. `--transcript -` is not a tool argument, because the MCP server's stdin is the protocol. A `.srt`, `.vtt` or `.txt` path is. `check_differentiation` returns the same JSON as `unbox-channel diff ... --json`. A command status of 2 is an MCP error with that command's stderr. Markdown is the summary on every surface. No MCP App widget was added. `break_down_channel`, `teardown_video` and `check_differentiation` are in 0.3.0. `agentLabels` on `break_down_channel` is the same object as `--agent-labels`. A payload that is not that shape is an MCP error with one English sentence, before a snapshot is loaded. |
| Agent skills | `channel-breakdown` and `video-teardown`, with `references/` (judgment rubric, allowed and banned wording). In 0.3.0, the skills only word a result that code returned. `channel-breakdown` calls `break_down_channel` and returns the summary unchanged. For one video's teardown, `channel-breakdown` and `video-teardown` call `teardown_video`. For a draft-title differentiation check, both call `check_differentiation`. `video-teardown` does not call `break_down_channel`. `break_down_channel` is in 0.3.0. |
| Claude Code plugin | Marketplace manifest that installs the skills and the MCP server. On main, the server is started with `npx -y github:udify-hq/unbox-channel mcp`. 0.3.0 includes the `mcp` command. This release leaves that start line unchanged and does not pin `unbox-channel@0.3.0`. |
| Library | `import` from `unbox-channel` |
| Chrome extension | R12. Built. Not published yet. Not part of v0.1. The engine is bundled, so no CLI is needed. A toolbar button opens a side panel. On a YouTube channel or video page the page supplies the one channel; otherwise the creator types it. The report is shown in the panel, in English or Vietnamese. Open full report opens the same HTML, built in the extension. .md and .json can be downloaded. The extension computes no number of its own. Published on the Chrome Web Store. The CLI's hidden Chrome reader is unchanged. The extension's tab reader is its own transcript path. |

Output: Markdown, JSON, self-contained HTML, and the chat summary (R8) for agents. The chat summary is in 0.3.0. It is in 0.3.0. In 0.3.0, the breakdown's HTML report opens by itself at the end of a run (`--no-open` to skip; `--json` writes the file and does not open). `channel` does not open a browser. On `channel`, that HTML file holds English and Vietnamese (no script); `--lang` only chooses which block is checked. In an agent, the plugin or MCP server is installed once and every later report takes one sentence. Release 0.3.0 is on npm and listed on the MCP Registry (`io.github.udify-hq/unbox-channel`); calibration (#17) is still open.

## 7. Videos that did well

- **Usual level** of a video = the median views of up to 10 long-form videos uploaded just before it and 10 just after it (by upload order, not counting itself). Upload order is used because the uploads list has no dates in no-key mode.
- **Ratio** = views / usual level. It is a division of public numbers and always carries the label *"Unbox estimate · not YouTube data"*.
- **The "outperformer" label** (ratio of 3 or more) is shown before calibration as "outperformer (provisional)", with the ratio next to it. Reports still list videos by ratio, descending. Calibration (section 10) sets the final threshold and removes the "provisional" mark.
- Left out: videos uploaded less than 28 days ago, livestreams, premieres, videos with hidden views. The number left out is shown under Not measured.
- Known limits: no-key views are rounded; older videos have had longer to gather views; views are not CTR or retention.

**Top videos vs the rest** (metadata of the whole history only, never the 10 breakdown videos): a trait is reported as "more common among top videos" when (proposed) at least 3 top videos have it, the difference is at least 20 percentage points, and it passes a permutation test (labels shuffled 1,000 times with a fixed seed; the real difference is larger in at least 95% of shuffles). The report prints how many traits were tried.

## 8. Measured by code and agent judgment

| Measured by code (`measured`) | Agent judgment (`judgment`) |
| --- | --- |
| Dates, cadence, length, views, ratio to the usual level, inflection point | Topic group names, title angle and promise |
| Title traits, repeated title frames, title similarity | Hook opening technique |
| Thumbnail families (hash), matching names and handles | Characters, art style, logo, distinctive thumbnail layout |
| Word counts, words per minute, questions, "you/your", time of the main question, verbatim sequences shared between transcripts | Beat labels, emotional-premise labels, "reads out material", "crowded trend, no own angle" |
| Picture changes per minute, colour, brightness, share of frames with large text (R6) | Footage type, framing, what on-screen text does (R6) |
| Comment themes by shared keywords, counts, top vs rest (R10); thumbnail brightness, colours, text area, families, top vs rest (R11) | Comment theme names (R10); what a thumbnail shows (R11) |
| Which evidence an idea rests on, and the check that it matches no "change" line (R7) | The sentence of each next video idea (R7) |
| "N of M" counts for every pattern, including patterns labelled by the agent | Suggested directions for the user's channel (must point to a "keep" line and must not match a "change" line) |

When the agent labels something (beats, premises), code does the counting and reports "seen in N of M"; the label is still marked judgment.

**Transcript sources**, in order for each video on the CLI: a file or text from the user > a public caption track > the "Show transcript" panel read with the installed Chrome, hidden, with a temporary profile (as Unslop does). When none works, the status is stated (no captions, could not fetch, unreadable, no narration) and the user is invited to paste the transcript. As in Unslop, a transcript read from YouTube is cached on the user's machine for 7 days, with its segment timestamps, so that a second run within the week does not read the same pages again. The cache stays on that machine, is never committed or sent anywhere. That order, and the CLI's hidden Chrome reader, stay as they are. The Chrome extension (R12) does not use that reader and does not change it. The extension's tab reader is its own transcript path: for each video the breakdown already selects, it opens the public watch page in a muted, paused background tab, one video at a time, reads the page's own "Show transcript" panel, and closes the tab. That path is not a new source in the CLI's order.

## 9. Data minimums (proposed, to be calibrated)

Every minimum below is Unbox's own threshold, not YouTube's, and is set by calibration (section 10).

| Part | Minimum | Below it |
| --- | --- | --- |
| Channel teardown | 10 long-form videos | Lists and counts are still printed; comparisons say "Not measured" |
| Ratio to the usual level | 20 long-form videos older than 28 days | "Not measured", absolute views only |
| Top videos vs the rest | 3 top videos and 10 others | "Not measured" |
| Cadence | 10 long-form videos with an exact date. The 80% dated-share gate is not applied to this section | Videos per month, the median gap, the weekday and the quarters say "Not measured", with the hint to set an API key. First upload uses its own rule: one dated oldest long-form video is enough |
| Inflection point | 30 videos; usual level after the point at least 2× the level before, held for at least 8 videos in a row | "No clear inflection" |
| Breakdown | 6 readable transcripts, whatever the selection size | Transcript patterns say "Not measured", with each video's status |
| A pattern in "keep" | Seen in at least half of the readable videos | Not shown; the number of patterns tried is still printed |
| Video teardown against the channel | 5 other videos of the same channel with saved analysis results. This video is not one of the 5 | Only this video's numbers |
| Differentiation check (R5) | Similarity line at 70% or above, provisional until calibration (#17). A frame is one the title-forms rules already report (at least 3 titles and 15%). A phrase is that frame on at least 2 breakdowns | Below 70% the percentage line is not printed. One breakdown does not produce a phrase line |
| Thumbnails | 10 thumbnails downloaded | "Not measured" |
| Comment themes (R10) | 20 comments on each of at least 3 top videos and 5 others | "Not measured" |
| Thumbnail patterns (R11) | 3 top videos and 10 others with a thumbnail | "Not measured" |
| Next video ideas (R7) | One topic or title trait more common among top videos, or one "keep" line with recurrence medium or high | "No idea with enough evidence" |
| Visual style (R6) | A storyboard with frames at most 10 seconds apart, for 6 of the 10 breakdown videos | "Not measured", with each video's status |
| Your channel (R9) | 5 long-form videos | "Not measured" |

## 10. Calibration plan

Goal: before removing the "provisional" mark from the "outperformer" label, the recurrence levels and the "keep" thresholds, show that Unbox (a) reports no pattern on data without one, (b) reproduces the conclusions of a manual analysis, (c) is stable between runs.

**Channel sample.** Real public channels, chosen outside the repository: a group of channels that already has a manual analysis to serve as the answer key, and a balanced sample of growing and non-growing channels of the same niche and age. The channel list and the data used to choose it do not go into the repository. Fixtures in the repository are fictional channels that reproduce the kinds of data seen.

**Measurements:**

1. Share of videos with a ratio of 2, 3 and 5 or more per channel; choose the "outperformer" threshold so that most channels have about 5–15% of videos above it.
2. False reports: run on label-shuffled data and on "flat" channels; the number of patterns reported must be close to zero.
3. Reproduction: on channels with a manual analysis, count the conclusions Unbox reaches and where it differs.
4. Stability: run again after 7 days; conclusions do not change just because views grew naturally.

**How it is run:** on the maintainer's own machine, not in the cloud (YouTube blocks requests from cloud hosts). Each run reports: number of channels, number of videos, what was measured, what was Not measured, before and after a threshold change. No real channel is named in the repository.

## 11. Data and privacy

- Reads only public pages, thumbnails, caption tracks and the transcript panel on public pages. No video or audio download. No sign-in.
- Runs only when the user types a command or an agent calls a tool; no background scanning.
- Spaces out requests, stops at the first refusal and says so in the report; no retry loops.
- Does not write other people's video or audio to disk. Stores on the user's machine only: the public uploads list (7 days), transcripts, preview frames and thumbnails read from public pages (7 days), public comments (3 days), analysis results, breakdown JSON. Reports never contain images read from YouTube (the R8 share card is drawn by Unbox and holds none) and quote only within the cap of principle 8.
- Sharing is the user's choice: nothing is uploaded. The share card hides the reference channel's name by default and carries no numbers about its performance (R8).
- No telemetry. The README's "Your data" section lists every host contacted and everything stored, where and for how long.
- Terms risk: reading public pages outside the API is a documented and accepted risk, as in Unslop. The README says so plainly.
- The Chrome extension (R12) follows this section. Nothing is uploaded. There is no account and no telemetry. It runs when the creator asks from the side panel, not on a schedule. Its own fetches send no cookies. The few continuation POSTs YouTube refuses from an extension page (`/youtubei/v1/browse` and `/youtubei/v1/next`) are the reads the breakdown already makes; a small script on `www.youtube.com` sends them, still with no cookies and with no header changed. That is not a new request. The extension's tab reader is its own transcript path (section 8). The CLI's hidden Chrome reader is unchanged. It posts nothing and edits nothing. A signed-in transcript tab can add watch history or a view, and the panel says so. Hosts are `www.youtube.com`, `youtu.be`, `i.ytimg.com`, and `www.googleapis.com` only when a key is set. It adds no other host. Anything it keeps stays on the user's machine for the same durations. Clear data empties it.

## 12. Prior art and the gap

| Tool | What it does | How Unbox differs |
| --- | --- | --- |
| vidIQ Outliers | Views / the channel's average views "in a similar time frame"; 2×, 5×, 10× marks | Paid, closed; uses the average; no top-vs-rest comparison; no "change" part |
| 1of10 | Views / the channel's "usual" views; outlier search, competitor tracking, title and thumbnail generation; MCP on the Pro plan | Paid, closed, formula not published; aimed at generating packaging |
| OutlierKit | Videos at "3–10× channel average"; AI scores videos on 7 criteria | Scores come from an AI, not measurements |
| NexLev | Large channel database, channel-level outlier score, transcripts, MCP | Paid; compares a channel with its niche rather than taking one channel apart |
| Subscribr | Script writing, ideas, MCP | A production tool |
| VidRush Brand Profile | Learns editing, script and thumbnail style from reference links so new videos look alike | Learns in order to resemble: the opposite of Unbox |
| kirbah/mcp-youtube (MIT) | MCP over the YouTube Data API, finds outlier channels | Needs an API key; raw data, no breakdown |

**The gap Unbox fills:** open source, local, no key; published formulas; "seen in N of M" instead of an AI score; a "change to stand apart" part tied to policy and official examples; draft titles checked against reference channels; a channel's inflection point.

Sources (checked 2026-12-07): vidIQ Outliers help page, 1of10 blog, OutlierKit comparison page (a competitor's page), VidRush Brand Profiles docs, kirbah/mcp-youtube README.

## 13. Risks and success measures

| Risk | Consequence | Mitigation |
| --- | --- | --- |
| A breakdown is read as a viral recipe | Following it brings no views; trust is lost | Fixed "seen in N of M" wording; recurrence level, never a prediction; labels marked "provisional" before calibration |
| False patterns from a small sample (10 videos) | Wrong suggestions | Minimums, go deeper, permutation test for comparisons, "No clear pattern" |
| Used to imitate another channel | The user's channel becomes a copy; harm to the reference channel | Mandatory "change" part, quotes capped and only as evidence, no full script, draft title check |
| Read as judging the reference channel | Harm to other creators | Wording is about the user's channel; no risk rating of others; no leaderboards |
| A shared report becomes a public verdict on the reference channel | Harm to other creators; trust in Unbox | The share card is about what the user learned and their own angle; the reference name is hidden by default; no views, ratios or rankings of the reference channel on the card; the full report is exported only on request |
| Starting without confirmation reads videos the user did not want | Wasted requests | The list is printed before reading; `--drop` / `--add` rerun on the cache; `--confirm` restores the pause |
| YouTube blocks or changes its pages | No-key mode breaks | Ingest has its own tests and degrades to "could not fetch"; paste-a-transcript path; API key |
| YouTube terms | Reputation | No video downloads, no bypassing blocks, a plain README |
| "Unbox" confused with unboxing videos | Hard to find | Always paired with "Channel Teardown" in descriptions and keywords |

| Measure | Source | Target |
| --- | --- | --- |
| Patterns reported on pattern-free fixtures and shuffled data | `npm test` | Zero. Blocks a release |
| "Change" lines with a policy and evidence level | `npm test` | 100% |
| Quotes over the cap of principle 8 in reports | `npm test` | Zero |
| Manual conclusions reproduced in calibration | Calibration notes | Set after the first run |
| "Wrong call" reports turned into fixtures | Wrong-call issue template | Every confirmed report |

## 14. Open questions

1. **Name:** "Unbox: Channel Teardown", package `unbox-channel`. Approved.
2. **R5 in v0.1:** titles only, script check later. Approved.
3. **Videos that did well:** kept in R1, sorted by ratio. Approved. The label rule was amended on 2026-12-07: see item 8.
4. **Transcripts of others are cached locally for 7 days, as in Unslop.** Decided by the maintainer on 2026-12-07, who accepts the risk (this replaces the earlier "no stored transcripts" decision). The cache stays on the user's machine and is never committed or shared.
5. **Calibration sample:** details kept outside the repository.
6. **Bridge to Unslop:** v0.1 copies the string comparison; calling the Unslop engine directly is for a later version.
7. **Preview frames cached locally for 7 days.** Decided by the maintainer on 2026-12-07, who accepts the risk. Like transcripts, they stay on the user's machine; reports never re-output images.
8. **"Outperformer" label before calibration.** Shown at a ratio of 3 or more, marked "provisional". Decided 2026-12-07. Calibration is still required before the mark is removed.
9. **Short quotes as evidence.** The hook line and section openers, with timestamps, "just enough, no more, no less". Replaces the earlier 10-word cap. Decided 2026-12-07; the approved #28 spec set the numbers in principle 8.
10. **Recurrence level instead of any score.** High, medium or low from the count, always next to "seen in N of M". Still no viral score and no view or revenue prediction; still no public rankings; fixtures stay fictional. Decided 2026-12-07.
11. **`watch` command.** Open. A candidate for after v0.1: re-runs the teardown of saved reference channels and reports what is new since the last run, only when the user types it, never in the background. Not in v0.1.
12. **One sentence to a report.** Decided by the maintainer on 2026-12-07: the default command is the breakdown, the first run checks the machine by itself, the report opens by itself, and R2 no longer waits for the user to confirm the 10 videos (the list is still printed first; `--confirm` restores the pause). On `main` since #119, for one channel. The chat summary is in 0.3.0. The tool does not open a browser. The summary is in 0.3.0.
13. **Report experience and share card (R8).** Decided 2026-12-07: one-screen summary, evidence in one click, an unlock action for each "Not measured", and a share card about what the user learned, with the reference channel's name hidden by default and no numbers about its performance. On `channel` since #80, the saved HTML file holds English and Vietnamese, and `--lang en|vi` chooses which is checked (default `en`). Markdown, JSON, the share card and `explain` stay English. Since #82, the cadence part of the Vietnamese evidence is the English cadence section, and the cadence limits lines that have no Vietnamese pair stay in English.
14. **Your channel next to the reference (R9).** Added to v0.1 on 2026-12-07.
15. **Changes since the last run.** Proposed on 2026-12-07 and dropped by the maintainer the same day; not in v0.1. The `watch` candidate (item 11) stays open.
16. **Visual style in v0.1.** Decided by the maintainer on 2026-12-07: R6 moves from Later into v0.1 as the "Visual style" section of the video teardown and breakdown, from public preview frames only, with no image in any report.
17. **Next video ideas in v0.1 (R7).** Decided 2026-12-07: up to 3 directions (topic, title angle, hook type) built from measured evidence, never a finished title or script.
18. **Inflection point in the summary.** Decided 2026-12-07: when R1 finds one, it leads the R8 summary with what changed around it.
19. **Viewer comment themes (R10).** Added to v0.1 on 2026-12-07.
20. **Thumbnail patterns of top videos (R11).** Added to v0.1 on 2026-12-07.
21. **"What not to copy" as its own part of R3.** Decided 2026-12-07: the reference channel's signature elements (repeated opening and closing lines, series names, characters and mascots, logo, name and handle, distinctive thumbnail style or layout) are listed apart from "Change".
22. **Channels per run and input.** Decided 2026-12-07: several channels are compared in the summary when there are 2 or more; input is a handle, channel ID, channel link or video link, several at once. Limit: 5 channels per run (confirmed by the maintainer), because each channel adds about 10 videos of spaced requests. On `channel`, a pattern is listed in that summary only when it passes that signal's own rule in at least 2 channels; the same channel id given more than once is rejected after the inputs resolve; two channels that only share a display title still compare, and the column header names the channel id; saved HTML stays one channel per file.
23. **Title check output (R5).** Decided 2026-12-07: similarity as a percentage with the matching video, the measured title traits the draft follows, and 2–3 directions to stand apart, never a rewritten title; Unslop as an optional deeper check.
24. **Chat summary inside agents (R8).** Decided by the maintainer on 2026-12-07. The summary in an agent chat is a fixed output of Unbox with one format per surface: a terminal screen, a card in chat apps that show MCP Apps results (Markdown otherwise), and Markdown in editor agents. The agent writes no number of its own. In 0.3.0, the summary is Markdown on every surface, including when `--lang vi` is set. No MCP App widget was added. The picture in the README is a mock on a fictional channel. The summary is in 0.3.0.
25. **Chrome extension (R12).** Decided by the maintainer on 2026-12-16. Unbox gets a Chrome extension that works the way the published Unslop extension works. It is not part of v0.1. Built. Not published yet. The engine is bundled, so no CLI is needed. The analysis runs on the creator's machine and nothing is uploaded. A toolbar button opens a side panel. On a YouTube channel or video page the page supplies the one channel; otherwise the creator types it. Permissions are `storage` and `sidePanel`, plus `www.youtube.com`, `youtu.be`, `i.ytimg.com`, and `www.googleapis.com` only when a key is set. It is published on the Chrome Web Store. This change does not publish it. The CLI's hidden Chrome transcript reader is left as it is. The extension's own transcript path reads each selected video from a muted, paused background tab, one at a time, then closes the tab. The report is shown in the panel, with Open full report for the same HTML built in the extension, and .md and .json downloads, in English or Vietnamese. The extension posts nothing and edits nothing. A signed-in transcript tab can add a watch-history entry or a view, and the panel says so. The extension adds no signal and no number. It does not include `watch` (item 11). Earlier specs left a browser extension out of their own scope. Those specs stay as they are. This decision covers R12 only. The eight answers are under R12. They are closed.
