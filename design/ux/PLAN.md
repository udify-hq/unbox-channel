# Unbox Channel extension: UX self-test and improvement plan

Date: 2026-12-17 (ICT). Repo udify-hq/unbox-channel @ 1402cc0 (main). Extension v0.3.0 (store build).
No code changed, nothing pushed. Evidence lives in /workspace/unbox-ux/.

## 0. Who we design for

**Persona: Linh, a small faceless creator.** She has about 30 videos and makes explainer or "psychology fact" videos. She found Zenn, a fast-growing channel in her niche, and installed Unbox from the Chrome Web Store. She isn't technical. She has never used a CLI, doesn't know what an "agent" is, and reads English as a second language, so she would rather read Vietnamese. She opens the side panel while she is on Zenn's channel page.

**Jobs to be done (in under 1 minute of reading):**
1. *What's working for this channel?* Its upload rhythm, title style, length, and which videos broke out.
2. *What should I copy, and what should I avoid?* The patterns worth learning, and the lines or formats that would make her look like a copy.
3. *What video should I make next?* One direction, or an honest "not enough yet, here's what would help".

**Bar for every element (owner's wording, "tinh tế"):** be simple, calm and polished. Lead with one clear takeaway. Put details behind progressive disclosure. Use no jargon, no developer text and no "Not measured" walls. Use the fewest elements that do the job. Every line below is judged against Linh: *would she understand it, and does it help one of the 3 jobs?*


### Design principles (the owner's bar: simple, easy, "tinh tế")
- **One takeaway first.** The panel's done state opens on a single "takeaway" card (one number + one sentence), then exactly 3 rows: works / avoid / try next. Everything else (chart, tables, how we count, not-measured notes, raw log, downloads) sits behind one "See full report" or "Details" link.
- **Fewer, calmer elements.** At most 1 primary button per state. No monospace on the user path. One accent colour per meaning (green = works, pink = avoid or breakout). The estimate note is said once.
- **Never show a failure as the answer.** An empty slot is replaced by something computed, or hidden. Gaps go to "How we count".
- **Microcopy.** Sentence case, short verbs, no jargon (glossary below), no CLI flags or agent mentions, numbers in the user's locale in the VI view (26.142).
- **Motion.** 150–200 ms ease-out fades between states; the progress bar animates width; the step list ticks; done focuses the takeaway; prefers-reduced-motion turns these off.
- **Honesty.** Every number shown is computed by the engine. The plan adds only one new stat ("top video vs the median of the rest", P2), computed by code and spec'd first.

### First-minute walkthrough: today vs after the plan

| Step | Today: what Linh sees and feels | After the plan |
|---|---|---|
| Install | Toolbar and panel header show a flat purple square on Nhu's machine (an old dev build); the store build shows a dark tile with an opaque cream box around it. Feels unfinished. | A crisp icon with a transparent background, the same in the toolbar, the side panel header and the store. |
| Open panel | "Break down one YouTube channel from public data. Every number is computed on this machine." plus a warning about watch history. The channel is prefilled. OK, but dry and technical. | One line of promise ("See what works on any channel: rhythm, titles, top videos."). Channel prefilled with "Filled in from the open tab". One button: **Break down this channel**. Time estimate. |
| Click | For about 20–30 s, **nothing appears** (the log is empty while videos and history are read: before/panel-2-running-1.png). Then a monospace log grows 2 lines per video ("Read transcript 1 of 10. About 10 transcript reads left." + "Reading transcripts: 1 of 10 (opens each video in a background tab)"). It ends with "About 1 transcript reads left" after 10 of 10. Feels like a terminal. Is it stuck? | One calm card: the step name, a progress bar, 4 step chips, "About 1 minute left. You can keep browsing.", Cancel. Raw lines only under "Show details". |
| Done | The log box stays, filling the panel. The report is a 280 px iframe below the fold (before/panel-3-done.png). The buttons are ".md", ".json". | The log collapses into one line ("✓ @Zenn0009 · 52 videos · 2 min"). The answer fills the panel: **one takeaway sentence**, then three short rows: *Works here / Avoid copying / Try next*, then "See full report". |
| Read headline | "No clear pattern: 1 eligible long-form videos older than 28 days, 20 needed" (Nhu's run), or "No clear pattern yet: 52 long-form videos, 4 at 3.0× or more (provisional)" (box run). Jargon, a self-contradiction (4 breakouts but "no pattern"), grammar errors. | "4 of 52 videos got 3× or more this channel's normal views. They share no title trait we can see yet." For a small or partly-read channel: what *can* be said (rhythm, top video vs the rest, title style). |
| Read cards and columns | Two "Not measured" cards both saying "usual level not measured"; "Nothing found that would make your channel look like this one, in what this version measures"; "No step to take in this version." Feels like the product failed. | No empty cards: a card that can't be computed is replaced by one that can (length, uploads per month, top video). An empty column says something helpful or is hidden. |
| Switch to VI | Half English: the lead sentence, "Not measured", "Up to 3 directions…", the whole Upload cadence block as raw English markdown in monospace; "cần một agent để gắn nhãn". | 100 % Vietnamese prose; numbers, video titles and product names stay as they are. |
| Next video | "No idea with enough evidence. Not measured: Not measured: … More channels, or the same breakdown with --more 10, would add evidence." A CLI flag in a browser extension. | "Not enough to suggest a topic yet. Compare 2–4 channels in this niche to find what they share." (Extension-only wording; no CLI or agent hints.) |

## 1. What I ran (A. reproduce)

- **CLI** on the box: "node dist/cli.js breakdown @Zenn0009 --no-open". The first 2 tries died on box network resets ("fetch failed", ECONNRESET / connect timeout on a watch page); the 3rd finished. Transcripts 0/10 and frames 0/10 (YouTube answered 429 to the CLI). Output: run/zenn.md.
- **Real extension** (store zip unpacked, loaded into headless Chrome 157 via CDP) on @Zenn0009: the 1st try showed a raw red "Failed to fetch" (box network); the 2nd finished in 140 s, **52 long-form videos, 10/10 transcripts, 10/10 frames**. A 3rd run with **no YouTube tab open** and cleared storage also got 52 (115 s).
- Screenshots in /workspace/unbox-ux/before/:
  - panel-1-idle
  - panel-2-running-1 (empty: no feedback in the first ~20 s)
  - panel-2-running-2 (log takes the panel)
  - panel-3-done (log still there; the report is below the fold)
  - panel-4-error-failed-to-fetch
  - report-{en,vi}-{top,full,narrow-top}

**Key finding: Zenn is not a 52-day-old channel.** It has 52 long-form videos with dates back to at least 2026-04-02 and hits of 5.4 M and 8.1 M views. Nhu's report saw only **14** because the **upload-history read failed on his run**, and the engine fell back to the 15-item RSS feed. It says so only in one line under "Limits" (src/ingest/youtube.ts:239: "The upload history could not be read (…) Only the newest videos from the public feed were checked."). Every "Not measured" in his report follows from that. I could not reproduce the failure on the box (3 extension runs read the history). The likely cause is a transient YouTube refusal or throttle on his network or session. Either way, **the panel must say it loudly and offer Retry**, and the report must not pretend the channel is small.

## 2. Audit (B)

### 2.1 Icon
- **Root cause of the purple square:** Nhu is running an **old unpacked build** (loaded from dist-extension after #165, before #166/#167). That build generated a flat RGB **#6b2d5b square** in code (git show cd0d16c:scripts/build-extension.js:63-81). The store zip (1402cc0) ships the new art (design/store/icon-*.png, copied at scripts/build-extension.js:65). Fix for Nhu now: remove the unpacked copy in chrome://extensions and use the store install (or rebuild and click Reload).
- Real issues still in the store build:
  - extension/manifest.json:5-7: "action" has no default_icon. Chrome falls back to "icons", but explicit is safer, and the side-panel header uses it.
  - The icon PNGs are fully opaque, with a cream (#f6f4ef) square behind the rounded navy tile (no alpha in the corners). On a dark or tinted toolbar this shows as a pale box around the tile.
  - icon-16.png: the cart/chart glyph turns to mush at 16 px (only 110 colours, no legible bars). It needs a pixel-hinted 16 px master (simplified glyph: tile + 3 bars).
  - extension/panel.html:83: the panel header has text only ("Unbox Channel"), no icon.

### 2.2 Panel layout and states (extension/panel.html, extension/panel.ts, extension/run.ts)
1. No state model. Idle, running, done and error are all the same page; panel.ts:131-171 only toggles button.disabled.
2. #progress is an unbounded monospace pre (panel.html:59-68). Every line is appended forever (panel.ts:155-158), and it is never collapsed after done (panel.ts:160-167).
3. 2 lines per transcript: the engine line plus the extension line (run.ts:88-91, transcript-tab.ts:31). Off-by-one: "About 1 transcript reads left" after 10 of 10 (src/breakdown-run.ts:397). No line during the channel and history reads, so the first ~20 s show nothing.
4. The report iframe is min-height 280 px and flex 1 inside a scrolling main (panel.html:77). With the log above it, the answer starts below the fold.
5. Errors show raw engine text: "Failed to fetch" (panel.ts:162, result.stderr). No plain message, no Retry.
6. History-read fallback is invisible in the panel (see §1).
7. No Cancel. "Clear data" is the only footer action, and it is destructive with no confirm (panel.ts:117-129).
8. ".md" and ".json" buttons are developer formats in the main row (panel.html:99-100).
9. The intro text is technical, and the watch-history warning is always visible (panel.html:88,91).

### 2.3 Copy, EN (judged against Linh)

| # | Today (where) | Problem |
|---|---|---|
| 1 | "No clear pattern: {reason}" (src/report/headline.ts:29, 61) → "No clear pattern: 1 eligible long-form videos older than 28 days, 20 needed" | jargon, plural error, a failure as the headline |
| 2 | "No clear pattern yet: 52 long-form videos, 4 at 3.0× or more (provisional)" (headline.ts:28) | contradicts itself; "3.0×", "provisional" |
| 3 | "{n} of {m} gaps are 1 days" (src/report/build.ts:157) | "gaps", "1 days" |
| 4 | "Daily uploads since 2026-10." (build.ts:274) | wrong when the history read failed; ISO month |
| 5 | "… · recurrence low (provisional)" (src/signals/breakdown.ts:205, 533-535) | jargon |
| 6 | "Titles address the viewer ("you") and in 2 of 5 most viewed in the last 12 months vs 3 of 5 newest" (breakdown.ts:533) | broken sentence ("and in") |
| 7 | figure "Not measured / usual level not measured" ×2 (build.ts:245; html.ts:124-125) | two identical empty cards |
| 8 | "Nothing found that would make your channel look like this one, in what this version measures." (html.ts:512) | confusing double negative |
| 9 | "No step to take in this version." (html.ts:515) | dead end |
| 10 | "No clear inflection." (html.ts:535) and "Inflection point (provisional)" | jargon; noise when nothing was found |
| 11 | "No idea with enough evidence. Not measured: Not measured: …" (src/signals/next-video-ideas.ts:273-277, the reason already starts with "Not measured:") | duplicated prefix |
| 12 | "…20 needed.." (build.ts:222 keeps the reason's period; html.ts:543 adds ". ") | double period |
| 13 | "…the same breakdown with --more 10, would add evidence." (next-video-ideas.ts:16) | CLI flag in the extension |
| 14 | "needs an agent to label them. Run it from Claude Code or another agent with the Unbox skill." (build.ts:228, src/report/unlock.ts:32) | not possible for an extension user |
| 15 | "Nothing for you to do: the channel has too few videos for this." / "…changes after calibration." (unlock.ts:26, 35) | noise; "calibration" |
| 16 | "Labels and levels: the 3.0× outperformer threshold and the inflection rule are provisional" (build.ts:233) | internal status shown to users |
| 17 | "Up to 3 directions from lines already measured. A direction is not a title or a script." (next-video-ideas output, shown in pre at html.ts:501) | monospace; meta text |
| 18 | "Unbox estimate · not YouTube data" repeated 3–4× on the first screen (html.ts:41, 531-534) | noise; say it once, near the numbers |
| 19 | Keep / Change / Do this next, with sub-labels "the system / to stand apart / your moves" (html.ts:528) | vague labels |
| 20 | "These are this channel's patterns, which may be its own style. Add 2–4 channels…" (html.ts:545) | fine idea, long |
| 21 | "Evidence" = the whole raw markdown in a pre (html.ts:547) | wall of text; tables as ASCII |
| 22 | "Repeated line, seen in 2 of 10 videos. If your channel copies this, it will look like this line." (breakdown.ts What-not-to-copy) | doesn't show the line itself up front |

### 2.4 Copy, VI
- Lead sentences fall back to English (html.ts:87-107, englishWhenMissing; html.ts:451). Nhu's screenshot: "Titles address the viewer…".
- Upload cadence is raw English markdown in a pre (html.ts:286, cadenceLines).
- "Not measured" stays English in figures and sections (html.ts:125, 298, 315, 339, 357, 380, 384, 406, 416, 428), and the Not measured list title is English (html.ts:548).
- "Thumbnail cho thấy gì: Not measured, cần một agent để gắn nhãn" (html.ts:416).
- Next video ideas body is English in a pre (html.ts:501); "provisional", "outperformer", "Unbox estimate · not YouTube data" are left in English (wording.ts:188, 227, 254; html.ts:291).

### 2.5 Small or partly-read channels
With fewer than 20 eligible videos, usual level, ratios, top-vs-rest, inflection and topic groups all go to "Not measured". The headline becomes the H7 failure line, 2 of 4 cards are empty, and Keep/Change/Next are mostly empty. The tool still *has* real numbers: upload rhythm (median gap, videos per month, day of week), title forms and title frames, length spread, the most viewed video vs the median of the rest, and transcript keep lines. It just doesn't lead with them.

## 3. Plan (C), prioritized by value to Linh

### P0: trust and first impression (blocks the "under one minute" goal)
1. **Correct icon everywhere.**
   - Before: purple square (old build) or a cream box around a navy tile, mushy at 16 px.
   - After: a transparent-corner tile, a hinted 16/32 px glyph, action.default_icon set, and the icon in the panel header.
   - Files: design/store/icon-*.png (new art, plus a 16 px master), extension/manifest.json, extension/panel.html.
   - Test: a build test checks that the manifest has action.default_icon for 16/32, that every PNG has an alpha channel with transparent corners, and that sizes match; screenshot the toolbar and side-panel header.
2. **Panel states: idle → running → done → error, and the result gets the space.**
   - Running: one card with the step name ("Reading the channel", "Reading upload history", "Reading captions · 6 of 10", "Reading preview frames"), a progress bar, step chips, a time hint, Cancel, and "Show details" for the raw log.
   - Done: the log collapses to one summary line with "Details ▸", and the report fills the rest of the panel (iframe height = the panel, not min-height 280).
   - Error: plain sentence plus **Try again** (e.g. "YouTube didn't answer. Check your connection and try again."). Raw text goes under Details.
   - Files: extension/panel.html, extension/panel.ts, extension/run.ts (progress events become structured {step, done, total} instead of strings), extension/transcript-tab.ts.
   - Test: a panel DOM test drives the 4 states with a stub run; the existing parity test keeps the numbers equal; Playwright screenshots at 400 px.
3. **Loud "partial read" banner.** If the upload history couldn't be read: "Only the 15 newest videos could be read. YouTube didn't return the full list. [Try again]".
   - Files: extension/panel.ts (detect the snapshot note), src/ingest/youtube.ts:239 exposes a machine-readable flag (no wording change in src/report).
   - Test: a unit test with a fetcher that fails the uploads page.
4. **Fix the 4 copy bugs Linh trips on first:** the "Not measured: Not measured:" doubling, "20 needed..", "1 days", and "eligible long-form videos" plural.

### P1: plain language, one takeaway first, full Vietnamese
5. **Headline rules: never lead with a failure.**
   - Order: a breakout finding (H3/H2) → a title frame (H5) → a breakout count phrased plainly (H6′) → a small-channel takeaway (rhythm + top video vs the rest) → only then a plain "not enough videos yet".
   - Files: src/report/headline.ts, src/report/build.ts.
6. **Rewrite the first screen:**
   - 1 headline, a lead of up to 2 sentences, 4 figure cards that are never "Not measured" (fall back in this order: uploads/month → typical length → top video → captions read), and 3 rows: *What works here / What to avoid copying / Try next*.
   - One estimate note near the cards.
   - The Not measured list moves into "About these numbers" (collapsed) and loses "Nothing for you to do" lines.
   - Files: src/report/build.ts, src/report/html.ts, src/report/wording.ts, src/report/unlock.ts.
7. **Hide CLI and agent hints in the extension.** Add surface: "extension" next to the existing orgLinks:false (run.ts:84). With it:
   - no --more, unbox …, Claude Code or agent unlocks;
   - "What thumbnails show" is dropped from the list (not a gap the user can fill);
   - .md/.json move into a "Download ▾" menu.
   - Files: src/report/html.ts, src/report/unlock.ts, src/signals/next-video-ideas.ts:16, extension/panel.*.
8. **Complete Vietnamese.**
   - Remove englishWhenMissing in the VI view.
   - Translate the cadence block (no pre), the "Not measured" labels, the next-ideas body, the footer and the estimate note.
   - Add a test that fails if the VI section contains any English sentence from a word list ("Not measured", "provisional", "Titles", "Up to", "needed").
   - Files: src/report/wording.ts, src/report/html.ts.
9. **Next video ideas are rendered as prose, not a pre.** With no idea, show one helpful line (see glossary #11).

### P2: polish
10. **Small-channel mode** (fewer than 20 eligible videos, or a partial read), a section "What we can already tell" with only computed facts:
    - rhythm (median gap, uploads/month, busiest weekday);
    - most viewed video vs the median views of the others (a new simple stat computed by code, labelled as such);
    - title forms and frames;
    - typical length range;
    - transcript keep lines.
    - Files: src/report/build.ts, src/report/html.ts, src/config.ts (threshold for the mode). Spec first in design/specs/.
11. **Evidence** renders as real tables, not the raw markdown pre (html.ts:547).
12. **Motion and microcopy:**
    - 150 ms fade or height transitions between states;
    - the progress bar eases;
    - focus moves to the headline when done;
    - honour prefers-reduced-motion;
    - dark mode keeps the #161411 / #f4efe8 palette.
13. "Clear data" gets a confirm. The intro and the watch-history note go into one short line with a "Why?" tooltip.

### Copy glossary: top strings, before → after (EN | VI)

| # | Before | After EN | After VI |
|---|---|---|---|
| 1 | No clear pattern: 1 eligible long-form videos older than 28 days, 20 needed | Not enough long-form videos to compare views yet. Here's what we can already tell. | Kênh còn ít video để so lượt xem. Đây là những gì đã thấy được. |
| 2 | No clear pattern yet: 52 long-form videos, 4 at 3.0× or more (provisional) | 4 of 52 videos got 3× or more this channel's normal views. They share no title trait we can see yet. | 4 trên 52 video có lượt xem gấp 3 lần trở lên so với mức thường của kênh. Chưa thấy điểm chung ở tiêu đề. |
| 3 | 8 of 13 gaps are 1 days | 8 of the last 13 uploads came a day apart | 8 trên 13 lần đăng gần nhất cách nhau 1 ngày |
| 4 | Daily uploads since 2026-10. | Posts almost every day (since Oct 2026). | Đăng gần như mỗi ngày (từ 10/2026). |
| 5 | usual level | normal views | lượt xem thường |
| 6 | outperformer (provisional) / 3.0× or more | breakout (3× normal views) | video bứt phá (gấp 3 lần mức thường) |
| 7 | recurrence low (provisional), seen in 5 of 10 | in 5 of the 10 videos we read | có ở 5 trên 10 video đã đọc |
| 8 | Titles address the viewer ("you") and in 2 of 5 most viewed … vs 3 of 5 newest | Titles talk to the viewer as "you" (5 of 10) | Tiêu đề nói thẳng với người xem ("you"), 5 trên 10 |
| 9 | Not measured · usual level not measured (2 cards) | *(card replaced by a computed one, e.g.)* 8:24 typical length | 8:24 độ dài thường gặp |
| 10 | No clear inflection. / Inflection point | *(hidden when none)* / Turning point | *(ẩn)* / Điểm bứt lên |
| 11 | No idea with enough evidence. Not measured: … --more 10 … | Not enough to suggest a topic yet. Compare 2–4 channels in this niche to find what they share. | Chưa đủ dữ liệu để gợi ý chủ đề. Hãy so 2–4 kênh cùng chủ đề để thấy điểm chung. |
| 12 | Nothing found that would make your channel look like this one, in what this version measures. | Nothing here you'd need to avoid. | Không có gì bạn cần tránh giống. |
| 13 | No step to take in this version. | *(column hidden, or)* Come back when the channel has more videos. | Quay lại khi kênh có thêm video. |
| 14 | Keep · the system / Change · to stand apart / Do this next · your moves | What works here / What to avoid copying / Try next | Điều đang hiệu quả / Điều nên tránh bắt chước / Thử tiếp |
| 15 | What thumbnails show: needs an agent to label them. Run it from Claude Code… | *(not shown in the extension)* | *(không hiện)* |
| 16 | Nothing for you to do: the channel has too few videos for this. | Needs about 20 videos with a date. | Cần khoảng 20 video có ngày đăng. |
| 17 | Labels and levels: the 3.0× outperformer threshold and the inflection rule are provisional. Nothing for you to do: changes after calibration. | *(moved into "About these numbers")* The 3× breakout line may be tuned later. | Mốc "gấp 3 lần" có thể được tinh chỉnh sau. |
| 18 | Unbox estimate · not YouTube data (3–4×) | Our estimate, not YouTube's numbers. (once) | Ước tính của Unbox, không phải số của YouTube. (một lần) |
| 19 | Up to 3 directions from lines already measured. A direction is not a title or a script. | Ideas come from what this channel already does. They're directions, not titles. | Gợi ý dựa trên những gì kênh đang làm: là hướng đi, không phải tiêu đề. |
| 20 | Repeated line, seen in 2 of 10 videos. If your channel copies this, it will look like this line. | Said word for word in 2 videos: "…". Don't reuse it. | Lặp nguyên văn ở 2 video: "…". Đừng dùng lại. |
| 21 | Read transcript 3 of 10. About 8 transcript reads left. (+ duplicate line) | Reading captions · 3 of 10 | Đang đọc phụ đề · 3/10 |
| 22 | Failed to fetch | YouTube didn't answer. Check your connection and try again. | YouTube chưa phản hồi. Kiểm tra mạng rồi thử lại. |
| 23 | Break down | Break down this channel | (button stays English: product strings are English) |

Product UI strings in the panel stay English (repo rule). Vietnamese is only in the report's VI view.

## 4. Issue split (max 2 open, no shared files)

| Order | Issue | Scope (files) | Runs with |
|---|---|---|---|
| 1a | **Panel states, icon, partial-read banner** (P0 1–3, P1 7 panel half, P2 12–13) | extension/*, design/store/icon-*, scripts/build-extension.js, src/ingest/youtube.ts (flag only), src/breakdown-run.ts:397 (off-by-one, structured progress) | 1b |
| 1b | **Plain copy and full Vietnamese** (P0 4, P1 6–9, glossary) | src/report/{html,wording,unlock,build}.ts, src/signals/next-video-ideas.ts, src/signals/breakdown.ts strings, test goldens | 1a |
| 2 | **Small-channel mode and headline rules** (P1 5, P2 10–11) | src/report/{headline,build,html}.ts, src/config.ts | after 1b merges |

- Each issue: a spec in design/specs/2026-12-1x-*.md first (with before/after strings and screenshots), tests first, then code.
- Afterwards: README/ROADMAP/PRD, then sync the Notion PRD and Roadmap in Vietnamese. "Cập nhật lần cuối" stays unchanged.
- Store: a new version (0.3.1/0.4.0) needs Nhu's separate yes, and Nhu uploads it himself.
- Testing per issue:
  - unit and golden tests (npm test, typecheck);
  - an extension parity test;
  - a Playwright run of the unpacked build on a fictional fixture for idle/running/done/error/partial screenshots at 400 px, light and dark;
  - one real @Zenn0009 run on Nhu's machine as acceptance.

## 5. Mockups (D)
- /workspace/unbox-ux/mockup-panel.png: idle, running, done (calm version).
- /workspace/unbox-ux/mockup-report.png: report top EN (Zenn, 52 videos) and VI small/partial-read variant (14 videos from the feed, illustrative).

Numbers are from the real runs today. Typical length, uploads/month, breakouts and title frames are computed by the tool. "Top video vs the median of the rest" is the one new stat proposed (P2 #10), computed by code.

## 6. Open questions for Nhu
1. Please remove the unpacked dev copy and use the store install. Does the icon look right then?
2. Can you send the .md of your Zenn run (or retry)? I want to confirm the history-read failure reason on your machine.
