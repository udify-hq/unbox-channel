# Report: each fact once, empty sections hidden, Evidence as tables

- Status: approved by the maintainer in the project chat on 2026-12-21.
- Issue: #251.
- From: the UX review of 0.5.3, approved by the maintainer in the project chat on 2026-12-21 (items 3 and 4).
- PRD: R8 (one-screen summary, evidence in one click). No requirement changes.
- Not this spec: any number, threshold, signal, `src/explain.ts`, `src/config.ts`; the content fixes in the "make the report easier to read" work (title drafts, comment themes, greeting phrases, number context, one "not measured" line at the end, the 3-line summary at the top). This spec lands after that work merges and keeps its sentences.

## What was seen

On the fictional `outliers-channel.json`, the HTML report is about 7,400 px tall on a 1280 px screen and 11,500 px on a phone. The breakout ratio (5.2×) is printed 4 times and the cadence ("Weekly, about 7 days apart") 4 times above Evidence: in Channel DNA, "What we can already tell", the key figures, and Build Your Channel Blueprint (Positioning and Production system). The 27-row Data table is open under the chart. Evidence is the raw Markdown in a monospace block, with `##` and `| --- |`, and repeats Most viewed and Newest twice. "--more 10" (a CLI flag) is printed in English and Vietnamese. Next Video Blueprint and What drives views can hold one not-measured sentence and nothing else. The download and share buttons come before the channel name and the headline.

## Behaviour

1. **Top of the page.** Order: language switch and one "Download / Share" menu on one row; then the channel line (name as a YouTube link, long-form count, read date); then the headline and the 3-line summary. Download PDF, Copy summary, Download card image and the three share links move into that menu.
2. **One "This channel" block.** Channel DNA, "What we can already tell" and the key figures become one block: the key figures (cards), then only the bullets whose fact is not on a card. Each fact appears once in this block.
3. **Blueprints point back.** Build Your Channel Blueprint drops Positioning and Production system lines that repeat a fact from "This channel", and keeps what is its own (launch sequence, the prompt). Headings become "Next video patterns" / "Mẫu cho video tiếp theo" and "Channel blueprint" / "Bản thiết kế kênh", so the two are told apart. The section nav uses the same names.
4. **Empty sections hidden.** A section whose only content is a not-measured or no-pattern sentence is not shown, and its reason joins the one "not measured" line at the end. Its nav link is not shown either.
5. **No CLI flags in HTML.** A sentence that names a flag says it in words: "A breakdown of more videos would add evidence." / "Phân tích thêm video sẽ có thêm bằng chứng." Markdown and the CLI keep the flag.
6. **Data table** is closed by default and shows its first 5 rows with "Show all N videos" / "Xem cả N video".
7. **Evidence** is closed by default and drawn as HTML: headings as headings, Markdown tables as tables, lists as lists, in the page font. Its Most viewed and Newest tables appear once.

## Tests (fictional fixtures)

- On `outliers-channel.json`: outside Evidence, the ratio string of the top video and the cadence label each appear at most twice in the visible English text, and at most twice in the Vietnamese text.
- No `--[a-z]` flag in the visible HTML outside Evidence code blocks.
- A fixture with no readable transcripts and no top-vs-rest shows neither What drives views nor Next video patterns, nor their nav links, and the end line names both reasons.
- Evidence contains no line starting with `## ` or `|---` and has `<table>` for each Markdown table; it is a closed `<details>`. The Data table is a closed `<details>` with 5 rows visible.
- The menu holds every download and share control; none sits above the headline outside it.

## Must not

- Drop a number from the report: a number moved out of a section is still in "This channel" or in Evidence.
- Change Markdown, JSON or the chat summary.
