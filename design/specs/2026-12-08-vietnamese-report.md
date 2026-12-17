# Spec: Vietnamese report and a language switch

- Issue: #77
- PRD: not in [docs/PRD.md](../../docs/PRD.md) or ROADMAP.md. The maintainer asked for this on 2026-12-08. This spec records that request and does not add another requirement.
- Uses: the approved HTML report spec [2026-12-07-html-report.md](2026-12-07-html-report.md), in particular section 5 (one self-contained file, inline CSS and SVG, no script, CSP `default-src 'none'; style-src 'unsafe-inline'`). Wording follows [docs/readme/README.vi.md](../../docs/readme/README.vi.md): natural Vietnamese, and commands, flags, file paths and product terms stay in English.
- Not in this spec: a change to how any number is computed, a new signal, calibration, or a translation of the README.
- Status: waiting for the maintainer to comment "duyệt spec" on the pull request that adds this file. No code until then.

## What the maintainer asked for

A Vietnamese version of the report, for Vietnamese users, and a language switch on the report. The Vietnamese is natural, local, and easy to understand. It is not a word-for-word translation.

## Which outputs

The smallest set that matches the request is the report the user reads, plus the switch on that report.

| Output | Vietnamese in this issue | Why |
|---|---|---|
| HTML report | Yes | This is the report the user reads. It is the file saved under the cache `reports/` folder and the copy `--html <file>` writes. |
| Language switch on that HTML file | Yes | The maintainer asked for a switch on the report. |
| Markdown printed by `channel` | No | The request is the report, not the terminal teardown. `renderMarkdown` in `src/teardown.ts` stays English. |
| The Evidence `<pre>` inside the HTML file | English view only | Today `renderHtml` pastes the English Markdown under "Evidence". The Vietnamese view does not include that English `<pre>`. It shows the same evidence in Vietnamese: each line's `<details>`, and the R1 sections, with the strings in "Evidence the Vietnamese view shows". |
| JSON report saved next to the HTML | No | Keys stay English. The string values already stored on the report stay English too, so `share` and the current tests keep reading one English report. This issue does not ask for a second JSON shape. |
| Share card (SVG, PNG, and the text version) | No | `unbox share` is a separate surface. Its labels stay the English strings in `src/report/card.ts`. |
| `explain` | No | `explain` prints how a number is computed. That text stays English. Translating it is not part of the report the user reads. |

CLI help and error messages stay English (CONTRIBUTING rule 7). This includes a bad `--lang` value.

## What is translated

Only Unbox's own wording. Text that comes from YouTube stays as published, in both languages, character for character:

- the channel name
- video titles, including a title cut at 40 characters on the timeline
- topic keywords taken from titles (the word "nhóm" around a keyword is Unbox's; the keyword inside the quotes is not)
- the measured title-frame pattern, including the channel's words and the slot tokens `[number]`, `[name]`, `[-ing word]` and `[...]`
- video ids, watch URLs, and timestamps

Numbers do not change between languages. The same counts, ratios, dates and view figures are printed in both views. Dates stay `YYYY-MM-DD`. View figures and the usual-level figure stay grouped as they are now (`toLocaleString("en-US")`), so `12,000` does not become `12.000`. A ratio stays `5.2×` with the same digits. The machine locale is not read: the HTML spec's determinism rule (same inputs, byte-identical HTML) would break if it were.

Product terms stay the English tokens `docs/readme/README.vi.md` already keeps, inside the Vietnamese sentences:

- `Unbox`
- `outperformer` and `(provisional)`
- `Not measured`
- `Unbox estimate · not YouTube data`
- `thumbnail` (README.vi keeps this word)
- `transcript`, `perceptual hash`, `Chrome`, `Chromium`, `Claude Code`

Commands, flags, environment variables and paths stay exactly as in the English report, including `unbox diff --title "..."`, `unbox video <id>`, `unbox video <id> --transcript file.srt`, `YOUTUBE_API_KEY`, and the README link in the unlock lines. The `"..."` stays literal. No title, topic or hook is written for the user.

Translating the report does not change what is measured. The `not-english` line still means the titles are not English, so question titles, "you" and capitalized words are not measured. It does not mean the report cannot be Vietnamese.

Agent label tokens the user passes in `--thumbnail-labels` stay the English ids (`face`, `product-or-object`, `before-after-split`, `map`, `arrow-or-circle`, `text-only`, `other`). The sentence around them is translated. Hue names that are degree ranges (`0°–30°`) stay as computed. The two word buckets `dark` and `light grey` are Unbox's labels and are in the glossary.

## How the language is chosen

`channel` gains one flag: `--lang en|vi`. The default is `en`. Any other value is an error in English on stderr, and no report is written.

That error returns 2. This is the code `main` already returns for a bad flag. In `src/cli.ts` on `main`, a bad `--top` returns 2, a `--thumbnail-labels` file that is not one returns 2, and a missing or unknown command returns 2. `process.exit(1)` runs only when `main` throws an unexpected error. Exit 2 here is that existing behavior.

The flag only chooses which language is visible when the file opens. It does not change Markdown, JSON, the share card, or `explain`. It does not read the machine's locale.

Both languages are always written into the one HTML file. `--lang vi` sets `checked` on the Vietnamese control. The default, and `--lang en`, set `checked` on the English control. Exactly one control is checked. The saved path stays `<cache dir>/reports/<channel id>-<YYYY-MM-DD>.html`, and `--html <file>` copies that same file. There is no second file and no `-vi` suffix.

## How the switch works

No script. The approved HTML spec forbids one, and a switch does not need one. This spec does not ask the maintainer to allow a script.

The file contains both languages. Two radio inputs, `name="unbox-lang"`, `id="lang-en"` and `id="lang-vi"`, sit at the top of `<body>`, before the report. Each has a visible `<label>`: `English` and `Tiếng Việt`, in that order, the same order as the README language line. The inputs are visually hidden and stay in the tab order (a clip, not `display: none`, so a label click still checks them).

The English block and the Vietnamese block are siblings inside one report container that follows the radios. CSS shows one block:

- `#lang-en:checked ~ .report .vi { display: none }`
- `#lang-vi:checked ~ .report .en { display: none }`

The checked label is marked (weight and underline are enough). `<html lang>` stays `en`, because changing it needs script. The Vietnamese block carries `lang="vi"`, and the English block carries `lang="en"`.

The existing print rule `details > * { display: block }` must not reveal the hidden language. The language wrappers are not direct children of `<details>`, and the print stylesheet repeats the two `display: none` rules with `!important`. The visible language's `<details>` still open in print, as the HTML spec requires.

Content-Security-Policy stays `default-src 'none'; style-src 'unsafe-inline'`. The radios, labels and CSS make no request. Inline SVG stays inline. The hostile-title escape test applies to both blocks: one `esc` function, both copies.

The timeline SVG is drawn twice, once per language, with the same points. The data table is drawn twice, with translated headers and the same cells. Repeating YouTube titles is expected. The HTML spec writes its size target as under 1 MB for 5 channels of 500 videos. Test 11 below is stricter than that sentence: one bilingual file stays under 1 MB. If the file is over 1 MB, the implementation pull request states the size in bytes. It does not add a script, and it does not drop a language, to get under the target.

## Where the Vietnamese sentences come from

`buildReport` still decides the lines, the numbers and the order, in English, and that English report is what the JSON file stores. `renderHtml` lays out two languages. It does not compute a median, a ratio or a threshold again.

The Vietnamese sentence uses the same choice the English one used: `headline.template`, the figure id, the line id, the Not measured code, and the numbers already on the report or on `report.teardown`. It does not recover a number by parsing the English sentence. If a number the Vietnamese sentence needs is not already stored as a field, the implementation may add an English key whose value is that same number. It does not rename or remove a key, and it does not add a Vietnamese key.

A Keep or Change line whose text comes from a signal is translated by its id (`trait:<id>`, `frame`, `thumb-family`), not by editing `src/signals/`. An id with no Vietnamese line fails the wording test. The English text is not a silent fallback.

## Glossary

Printed Vietnamese, for the labels in `src/report/` as of `main` on 2026-12-08. Product tokens that stay English are shown as printed. The gloss in the third column is the one README.vi already uses, or a short gloss in that style; it is not a second claim.

### Columns, sections, table, timeline

The three column headings are printed once, as the heading, in this form and no other: **Giữ lại**, **Thay đổi để khác biệt**, **Làm tiếp theo**.

| English | Printed in the Vietnamese view | Gloss, where the English token stays |
|---|---|---|
| Keep | Giữ lại | the heading |
| the system | hệ thống | the small subtitle under Giữ lại |
| Change / to stand apart | Thay đổi để khác biệt | one heading. The English subtitle "to stand apart" is inside it, so this column has no second subtitle |
| Do this next | Làm tiếp theo | the heading |
| your moves | việc của bạn | the small subtitle under Làm tiếp theo |
| Evidence | Bằng chứng | |
| Not measured | Not measured | không đo được |
| Data | Số liệu | |
| Title | Tiêu đề | the cell text is the YouTube title |
| Views | Lượt xem | |
| Usual level | Mức thường ngày | |
| Ratio | Tỷ lệ | |
| Date | Ngày | |
| no ratio | không có tỷ lệ | |
| n/a | không có | |
| and N more | và còn N nữa | the digits are unchanged |
| N of M | N trên M | |
| judgment | nhận định | the line is still an agent label, not a measurement |
| outperformer (provisional) | outperformer (provisional) | README.vi keeps this label. The footer prints the English token `provisional`. "tạm thời" explains that token for a reader of this spec. The footer does not print tạm thời |
| outperformer | outperformer | only if the provisional mark is off |
| Unbox estimate · not YouTube data | Unbox estimate · not YouTube data | ước tính của Unbox, không phải dữ liệu YouTube |
| No clear inflection. | Chưa thấy điểm chuyển rõ. | |
| inflection (provisional) | điểm chuyển (provisional) | |
| log scale | thang log | |
| long-form videos | video dài | |
| read {date} | đọc {date} | |
| Unbox channel breakdown | Unbox · mổ xẻ kênh | |
| Not in this version yet | Bản này chưa có | |
| Made with Unbox | Làm bằng Unbox | on the HTML footer; the share card keeps "Made with Unbox" |
| upload 1 … upload N | đăng 1 … đăng N | |
| line: usual level | đường: mức thường ngày | |
| hollow: no ratio | chấm rỗng: không có tỷ lệ | |
| highlighted: {ratio}× or more, provisional | tô đậm: từ {ratio}× trở lên, provisional | |
| No videos with views to plot | Không có video nào có lượt xem để vẽ. | |
| Views per video, by upload date | Lượt xem từng video, theo ngày đăng | |
| Views per video, by upload order | Lượt xem từng video, theo thứ tự đăng | |
| {title}: {views} views | {title}: {views} lượt xem | title unchanged; views grouped as in English |

### Empty states and the one-channel note

| English | Vietnamese |
|---|---|
| No clear pattern among top videos yet. | Chưa thấy mẫu rõ ở các video đứng đầu. |
| Nothing found that would make your channel look like this one, in what this version measures. | Chưa thấy điều gì, trong những gì bản này đo, khiến kênh của bạn trông giống kênh này. |
| No step to take in this version. | Bản này chưa có bước nào để làm. |
| These are this channel's patterns, which may be its own style. Add 2–4 channels of the same niche to see what they share. | Đây là mẫu của riêng kênh này, có thể chỉ là phong cách của kênh. Thêm 2–4 kênh cùng ngách để thấy chúng giống nhau ở điểm nào. |

### Footer

English, unchanged in the English view:

"Counts from public data. Views ÷ usual level is an Unbox estimate · not YouTube data. Some labels may be tuned as we learn more. Patterns are correlations, not causes. No view or revenue prediction."

Vietnamese view, the same claims:

"Số đếm lấy từ dữ liệu công khai. Ước tính của Unbox, không phải số của YouTube. Một số cách gọi có thể được chỉnh khi chúng tôi biết thêm. Các mẫu là tương quan, không phải nguyên nhân. Không dự đoán lượt xem hay doanh thu."

"Not in this version yet" items:

| English | Vietnamese |
|---|---|
| channel breakdown from transcripts (Keep, Change, What not to copy) | phân tích kênh từ transcript (Giữ lại, Thay đổi để khác biệt, Không được chép) |
| video teardown | mổ xẻ video |
| title check | kiểm tra tiêu đề |
| next video ideas | ý tưởng video tiếp theo |
| several channels side by side | nhiều kênh cạnh nhau |
| your channel next to the reference | kênh của bạn cạnh kênh tham khảo |

### Headline templates

The same template id, the same numbers, `(provisional)` kept where the English template prints it.

| Id | Vietnamese |
|---|---|
| H1 | {n} trên {m} kênh có điểm chung này: {phrase} |
| H2 | Mức thường ngày của kênh này tăng khoảng {rise}× quanh {where} và giữ ở mức đó (provisional) |
| H3 | Trong {b} video đứng xa nhất so với mức thường ngày của kênh, {a} video {phrase}, so với {c} trên {d} video còn lại (provisional) |
| H4 | {phrase}, thấy ở {n} trên {m} video đã đọc · mức lặp lại cao (provisional) |
| H5 | {n} trên {m} tiêu đề dùng cùng một khung tiêu đề: "{pattern}" |
| H6 | Chưa thấy mẫu rõ: {m} video dài, {k} video từ {ratio}× trở lên (provisional) |
| H7 | Chưa thấy mẫu rõ: {reason} |

`{where}` is `đăng {position} trên {of}`, plus the same `(YYYY-MM-DD)` when the English has a date. `{pattern}` and `{phrase}` follow the rules above. Recurrence words, for H4 and for a later Keep line that carries one: high → cao, medium → vừa, low → thấp, next to the count, as now.

H3 names the videos that have the trait. `{phrase}` follows `{a} video`, so the reader hears that those videos have it. The same digits as the English sentence, and `(provisional)` where the English template prints it.

A title trait, `words-short`, with the digits the English sentence would print as 3, 5, 1 and 8:

"Trong 5 video đứng xa nhất so với mức thường ngày của kênh, 3 video có tiêu đề từ 6 từ trở xuống, so với 1 trên 8 video còn lại (provisional)"

A length trait, `length-below-q25`, with those same digits:

"Trong 5 video đứng xa nhất so với mức thường ngày của kênh, 3 video nằm trong một phần tư video ngắn nhất của kênh, so với 1 trên 8 video còn lại (provisional)"

### Cadence and key figures

| English | Vietnamese |
|---|---|
| Daily | Hằng ngày |
| 2–3 a week | 2–3 lần một tuần |
| Weekly | Hằng tuần |
| Every 2 weeks | Hai tuần một lần |
| Monthly | Hằng tháng |
| Every {d} days | Mỗi {d} ngày |
| Sunday … Saturday | Chủ Nhật, Thứ Hai, Thứ Ba, Thứ Tư, Thứ Năm, Thứ Sáu, Thứ Bảy |
| {day}s, {k} of {n} gaps are {d} days | {day}, {k} trên {n} khoảng cách giữa các lần đăng là {d} ngày |
| {cadence} uploads since {YYYY-MM}. | Đăng {cadence} từ {YYYY-MM}. |
| usual level of the {n} newest measured videos, {trend} | mức thường ngày của {n} video mới nhất đã đo, {trend} |
| rose around upload {p} | tăng quanh lần đăng {p} |
| no clear inflection | chưa thấy điểm chuyển rõ |
| highest ratio: {title} | tỷ lệ cao nhất: {title} |
| usual level not measured | mức thường ngày chưa đo được |

The big cadence word is the Vietnamese row above. `~{number}` keeps the tilde and the English grouping.

### Lead, Keep and Change notes, Do this next

| English | Vietnamese |
|---|---|
| More common among top videos (provisional): {text}, {n} of {m}. | Hay gặp hơn ở các video đứng đầu (provisional): {text}, {n} trên {m}. |
| What would make your channel look like this one: {text}, {n} of {m}. | Điều làm kênh của bạn trông giống kênh này: {text}, {n} trên {m}. |
| of top videos vs {a} of {b} others · more common among top videos (provisional) | ở video đứng đầu, so với {a} trên {b} video còn lại · hay gặp hơn ở các video đứng đầu (provisional) |
| Title frame "{pattern}" | Khung tiêu đề "{pattern}" |
| titles | tiêu đề |
| Thumbnail family (same layout by perceptual hash) | Nhóm thumbnail cùng bố cục (perceptual hash) |
| thumbnails | thumbnail |
| Check your draft titles against this channel. | So tiêu đề nháp của bạn với kênh này. |
| Tear down the video furthest above the usual level. | Mổ xẻ video đứng xa nhất trên mức thường ngày. |
| Add 2–4 channels from your niche to see what the niche shares, not one channel. | Thêm 2–4 kênh cùng ngách để thấy các kênh đó giống nhau ở điểm nào, chứ không chỉ một kênh. |
| Put your own channel next to this one. | Đặt kênh của bạn cạnh kênh này. |

The command under each "Do this next" line is the English command, unchanged.

### Not measured: part names

| English part | Vietnamese |
|---|---|
| Views relative to the usual level | Lượt xem so với mức thường ngày |
| Recent videos | Video mới |
| Top videos vs the rest | Video đứng đầu so với phần còn lại |
| Title traits that depend on language | Dạng tiêu đề phụ thuộc ngôn ngữ |
| Topic groups | Nhóm chủ đề |
| Thumbnails | Thumbnail |
| What thumbnails show | Thumbnail cho thấy gì |
| Length per period | Thời lượng theo từng giai đoạn |
| Cadence | Nhịp đăng |
| Inflection point | Điểm chuyển |
| Labels and levels | Nhãn và mức |

### Unlock lines

The URL, the command and `YOUTUBE_API_KEY` stay as in English. `{n}` and the day count are the same digits the English line prints.

| Code | Vietnamese |
|---|---|
| no-dates | Đặt YOUTUBE_API_KEY (miễn phí) để đọc ngày chính xác: {url} |
| few-dated | Đặt YOUTUBE_API_KEY (miễn phí) để đọc ngày chính xác: {url} |
| too-recent | Chạy lại sau, khi thêm {n} video đủ {days} ngày. |
| channel-small | Không có việc gì bạn cần làm: kênh không đủ video cho phần này. |
| few-top | Không có việc gì bạn cần làm: chưa đủ video đứng trên mức thường ngày để so. |
| no-transcript | Đưa một file transcript: unbox video <id> --transcript file.srt |
| captions-locked | Cài Chrome hoặc Chromium; Unbox đọc bảng transcript bằng trình duyệt đó. |
| could-not-fetch | Thử lại sau; Unbox không thử lại sau khi bị từ chối. |
| few-thumbnails | Không có việc gì bạn cần làm: không đọc được đủ thumbnail. |
| needs-agent | Chạy từ Claude Code hoặc một agent khác có skill của Unbox. |
| not-english | Chưa có việc gì bạn cần làm: đo các ngôn ngữ khác của tiêu đề sẽ có sau. |
| no-reference-time | Không có việc gì bạn làm từ dòng lệnh; bên gọi thư viện truyền thời điểm dữ liệu được đọc. |
| calibration | Không có việc gì bạn cần làm: phần này đổi sau khi hiệu chỉnh. |

Reasons that `build.ts` writes next to those codes, with the same numbers:

| English | Vietnamese |
|---|---|
| {a} videos with an exact date, {b} needed | {a} video có ngày chính xác, cần {b} |
| fewer than {p}% of long-form videos have an exact date ({a} of {b}) | chưa tới {p}% video dài có ngày chính xác ({a} trên {b}) |
| {n} videos under {days} days old or of unknown age are not compared yet | {n} video chưa đủ {days} ngày, hoặc chưa rõ tuổi, nên chưa được so |
| titles are not in English, so questions, "you" and capitalized words are not measured | tiêu đề không phải tiếng Anh, nên câu hỏi, chữ "you" và chữ viết hoa chưa được đo |
| needs an agent to label them | cần một agent để gắn nhãn |
| the {ratio}× outperformer threshold and the inflection rule are provisional | ngưỡng outperformer {ratio}× và quy tắc điểm chuyển đang provisional |

A reason that arrives from the teardown with only the `Not measured:` prefix removed is still Unbox wording. The Vietnamese line for that code uses the count already on the teardown, not a fresh translation of whatever sentence the signal happens to return. The wording test lists each code the fictional fixtures emit.

### Line text that comes from a signal id

These are Unbox's phrases. The report prints them as Keep or Change text. The id is the key; the English label stays in the JSON.

| Id | Vietnamese label | Vietnamese phrase, for H3 |
|---|---|---|
| words-short | 6 từ trở xuống | có tiêu đề từ 6 từ trở xuống |
| words-long | 11 từ trở lên | có tiêu đề từ 11 từ trở lên |
| number | Có chứa một số | có một số trong tiêu đề |
| question | Câu hỏi | có câu hỏi trong tiêu đề |
| you | Nói với người xem ("you") | nói với người xem ("you") trong tiêu đề |
| caps-word | Có chữ viết hoa | có chữ viết hoa trong tiêu đề |
| brackets | Có ngoặc | có ngoặc trong tiêu đề |
| colon-or-dash | Có dấu hai chấm hoặc gạch ngang | có dấu hai chấm hoặc gạch ngang trong tiêu đề |
| length-above-median | Dài hơn thời lượng đứng giữa của kênh | dài hơn thời lượng đứng giữa của kênh |
| length-below-q25 | Nằm trong một phần tư video ngắn nhất của kênh | nằm trong một phần tư video ngắn nhất của kênh |
| thumb-bright | Thumbnail sáng hơn mức thường của kênh | có thumbnail sáng hơn mức thường của kênh |
| thumb-dark | Thumbnail tối hơn mức thường của kênh | có thumbnail tối hơn mức thường của kênh |
| thumb-contrast | Thumbnail tương phản cao so với kênh này | có thumbnail tương phản cao so với kênh này |
| thumb-hue:{name} | Thumbnail chủ yếu {name} | có thumbnail chủ yếu {name} |
| thumb-text | Chữ lớn trên thumbnail (ước tính) | dùng chữ lớn trên thumbnail (ước tính) |
| thumb-big-shape | Một mảng lớn trên thumbnail | có một mảng lớn trên thumbnail |
| thumb-family:{id} | Thumbnail trong nhóm {id} (cùng bố cục, perceptual hash) | có thumbnail trong nhóm {id} (cùng bố cục, perceptual hash) |
| thumb-label:{token} | Thumbnail cho thấy: {token} | có thumbnail cho thấy: {token} |
| topic:{id} | Nhóm '{name}' | nằm trong nhóm '{name}' |
| frame (the Change line) | Khung tiêu đề "{pattern}" | dùng khung tiêu đề "{pattern}" |

`{name}` on a hue is `tối` for `dark`, `xám nhạt` for `light grey`, and the degree range unchanged. `{token}` is the English agent label. `{name}` on a topic and `{pattern}` on a frame stay as published or as computed. A family id stays the id.

The Keep or Change label for `length-below-q25` is "Nằm trong một phần tư video ngắn nhất của kênh". The H3 phrase is "nằm trong một phần tư video ngắn nhất của kênh", so it continues "{a} video {phrase}". That means the video is shorter than the channel's 25th percentile length, so it is among the shortest quarter of the channel's videos.

`length-above-median` stays "Dài hơn thời lượng đứng giữa của kênh" as the label and "dài hơn thời lượng đứng giữa của kênh" as the H3 phrase. "Thời lượng đứng giữa" means the median duration, the middle duration when the durations are lined up, so the phrase means longer than the channel's median duration.

The share card's own strings ("What I learned from a channel in my niche", "My angle", "Run a breakdown first", "Nothing found yet", "Change to stand apart", the card footer) are not given Vietnamese here, because the card stays English.

## Evidence the Vietnamese view shows

The English view keeps today's Evidence block: the English Markdown `<pre>`. The Vietnamese view does not include that `<pre>`. A Vietnamese reader still gets the evidence, in two places, with the words below. YouTube titles, watch URLs, the digits of a ratio and of a count, dates, durations (`m:ss` or `h:mm:ss`), and a timestamp's `&t={seconds}s` stay unchanged. The strings that stay English are listed here, with the reason.

### Inside each line's `<details>`

This is the list `renderHtml` already prints for a Keep or Change line. Both language views have it. The Vietnamese view uses these words:

| What is in the list | Vietnamese view | Stays as in English, and why |
|---|---|---|
| The link text | the video's title | YouTube text, as published |
| The link target | `https://www.youtube.com/watch?v={id}` | the public URL |
| ` · {ratio}×` | the same digits and `×` | a number. There is no extra Unbox word on the ratio |
| ` · outperformer (provisional)` | outperformer (provisional) | the product token, same as the rest of this spec. Printed only when the English list prints it |
| ` · outperformer` | outperformer | the same token when the provisional flag is off |
| `and {n} more` | và còn {n} nữa | the digits are the same |
| A timestamp link, when a later part adds one | the same URL, including `&t={seconds}s` | the HTML spec's timestamp. The file does not show one today, and it shows no quote until #28. There is no separate Unbox label on the timestamp |

The Unbox words in this list are "và còn {n} nữa" and, around the list, the line text from the glossary. The title, the URL, the ratio, and `outperformer (provisional)` stay English for the reasons in the table. That is the whole of the `<details>` evidence. Nothing else in it is left as an English sentence.

### R1 sections under Bằng chứng

Under the heading **Bằng chứng**, the Vietnamese view shows the same parts as the English Markdown, in the same order, with these headings and sentences. `src/teardown.ts` still prints the English Markdown for the terminal. The Vietnamese sections are laid out from `report.teardown` when the HTML is rendered. They do not recompute a median, a ratio or a threshold.

What stays unchanged in every section, and why: video titles and topic keywords (YouTube text); title-frame patterns, including the slot tokens (the measured pattern); quarter labels such as `2024 Q1` (the computed bucket); `source` values `file`, `rss`, `youtube-data-api` and `public-pages` (the snapshot's source id); `Short` and `Shorts` (YouTube's format name, with the same count); `API key`, `YOUTUBE_API_KEY`, `outperformer`, `(provisional)`, `Not measured`, and `Unbox estimate · not YouTube data` (the product tokens); `Livestream` and `premiere` (YouTube's names). A note copied from the snapshot stays as stored, because it is input, not an Unbox sentence. View counts stay grouped with `en-US`.

| English | Vietnamese |
|---|---|
| Channel teardown: {title} | Mổ xẻ kênh: {title} |
| Source: {source}. Long-form videos counted: {n} (left out: {k} Short / Shorts). | Nguồn: {source}. Số video dài: {n} (để ngoài: {k} Short / Shorts). |
| Earliest dated upload | Lần đăng có ngày sớm nhất |
| First upload | Lần đăng đầu |
| Median length: {clock} | Thời lượng đứng giữa: {clock} |
| Most viewed | Nhiều lượt xem nhất |
| Newest | Mới nhất |
| Title / Views / Length / Date | Tiêu đề / Lượt xem / Thời lượng / Ngày |
| n/a | không có |
| Views relative to the channel's usual level | Lượt xem so với mức thường ngày của kênh |
| Usual level: median views of up to {w} videos before and {w} after, by upload order. {a} of {b} long-form videos measured. | Mức thường ngày: lượt xem đứng giữa của tối đa {w} video trước và {w} video sau, theo thứ tự đăng. Đo được {a} trên {b} video dài. |
| {a} of {b} measured videos are at {ratio}× or more (outperformer, provisional threshold). | {a} trên {b} video đã đo đạt từ {ratio}× trở lên (outperformer, ngưỡng provisional). The parenthetical is omitted when the count is 0, as in English. |
| Title / Views / Usual level / Ratio / Label / Date | Tiêu đề / Lượt xem / Mức thường ngày / Tỷ lệ / Nhãn / Ngày |
| Title forms | Dạng tiêu đề |
| Measured on {n} long-form titles. | Đo trên {n} tiêu đề của video dài. |
| {reason}: only word count, numbers, brackets and separators are measured. | {reason}: chỉ đo số từ, chữ số, ngoặc và dấu ngăn cách. |
| Titles are not in English (language-dependent traits not measured) | Tiêu đề không phải tiếng Anh (các dạng phụ thuộc ngôn ngữ chưa được đo) |
| Trait / Seen in | Dạng / Thấy ở |
| {a} of {b} | {a} trên {b} |
| No clear pattern. | Chưa thấy mẫu rõ. |
| No repeated title frame ({n} titles). | Không có khung tiêu đề lặp ({n} tiêu đề). |
| Repeated title frames: | Khung tiêu đề lặp: |
| "{pattern}": {a} of {b} titles. Evidence: {titles} | "{pattern}": {a} trên {b} tiêu đề. Bằng chứng: {titles} |
| and {n} more | và còn {n} nữa |
| Topic groups | Nhóm chủ đề |
| No clear group: titles share no keyword in {n} or more videos. | Chưa thấy nhóm rõ: không từ khóa nào có trong {n} video trở lên. |
| Groups by shared title keywords. {long} long-form videos: {in} in {g} group/groups, {other} other. | Nhóm theo từ khóa chung trong tiêu đề. {long} video dài: {in} video trong {g} nhóm, {other} video còn lại. |
| Median ratio: Unbox estimate · not YouTube data. | Tỷ lệ đứng giữa: Unbox estimate · not YouTube data. |
| Group (keywords) / Videos / Median views / Median ratio / Outperformers (provisional) | Nhóm (từ khóa) / Video / Lượt xem đứng giữa / Tỷ lệ đứng giữa / outperformer (provisional) |
| n/a ({k} with a ratio) | không có ({k} video có tỷ lệ) |
| Inflection point (provisional) | Điểm chuyển (provisional) |
| No clear inflection: {reason} | Chưa thấy điểm chuyển rõ: {reason} |
| {n} eligible videos, {need} needed. | {n} video đủ điều kiện, cần {need}. |
| The usual level rose about {rise}× around {where} and stayed there (provisional): about {before} views before, about {after} after. | Mức thường ngày tăng khoảng {rise}× quanh {where} và giữ ở mức đó (provisional): khoảng {before} lượt xem trước đó, khoảng {after} sau đó. |
| upload {position} of {of} | đăng {position} trên {of} |
| (between {date} and {date}) | (giữa {date} và {date}) |
| {n} other rises pass the rule (upload {list}). | {n} lần tăng khác cũng đạt quy tắc (lần đăng {list}). |
| Around this point ({b} videos before, {a} after; seen around the point, not tested; correlation, not cause): | Quanh điểm này ({b} video trước, {a} video sau; thấy quanh điểm này, chưa kiểm định; tương quan, không phải nguyên nhân): |
| before {a} of {b}, after {c} of {d} | trước {a} trên {b}, sau {c} trên {d} |
| judgment | nhận định |
| Median length: before {clock}, after {clock} | Thời lượng đứng giữa: trước {clock}, sau {clock} |
| Upload gap: before {gap}, after {gap} | Khoảng cách giữa các lần đăng: trước {gap}, sau {gap} |
| {n} days | {n} ngày |
| n/a (fewer than {p}% of the videos on that side are dated) | không có (chưa tới {p}% video bên đó có ngày) |
| Length | Thời lượng |
| Not measured: no long-form video has a known length. | Not measured: không video dài nào có thời lượng đã biết. |
| Not measured: {n} long-form videos with a known length, {need} needed for periods and top vs rest. | Not measured: {n} video dài có thời lượng đã biết, cần {need} để chia giai đoạn và so video đứng đầu với phần còn lại. |
| {n} long-form videos. Shortest {a}, 25th percentile {b}, median {c}, 75th percentile {d}, longest {e}. | {n} video dài. Ngắn nhất {a}. Khoảng một phần tư số video ngắn hơn {b}. Thời lượng đứng giữa {c}. Khoảng ba phần tư số video ngắn hơn {d}. Dài nhất {e}. |
| Median length per quarter | Thời lượng đứng giữa theo từng quý |
| Median length per block of 10 videos by upload order (most videos have no date without an API key) | Thời lượng đứng giữa theo từng nhóm 10 video, theo thứ tự đăng (phần lớn video không có ngày nếu không có API key) |
| Period / Videos / Median length | Giai đoạn / Video / Thời lượng đứng giữa |
| videos {a}–{b} (oldest) | video {a}–{b} (cũ nhất) |
| Median length of top videos ({n}, {outperformer label}): {clock}; of the others ({m}): {clock}. | Thời lượng đứng giữa của các video đứng đầu ({n}, {outperformer label}): {clock}; của các video còn lại ({m}): {clock}. |
| Thumbnails | Thumbnail |
| Not measured: {n} thumbnails could be read, {need} needed. | Not measured: đọc được {n} thumbnail, cần {need}. |
| Thumbnails measured: {a} of {b}. Largest family: {c} of {d} thumbnails. Large text (estimated): {e} of {d}. | Thumbnail đã đo: {a} trên {b}. Nhóm lớn nhất: {c} trên {d} thumbnail. Chữ lớn (ước tính): {e} trên {d}. |
| Largest family: none | Nhóm lớn nhất: không có |
| Family {id} (same layout by perceptual hash): {a} of {b}. Evidence: {titles} | Nhóm {id} (cùng bố cục, perceptual hash): {a} trên {b}. Bằng chứng: {titles} |
| What thumbnails show: Not measured, needs an agent to label them. | Thumbnail cho thấy gì: Not measured, cần một agent để gắn nhãn. |
| {n} thumbnail traits sent to the top-vs-rest comparison. | {n} dạng thumbnail được đưa vào phần so video đứng đầu với phần còn lại. |
| Top videos vs the rest | Video đứng đầu so với phần còn lại |
| Top videos: {outperformer label}. Correlation, not cause. Unbox estimate · not YouTube data. | Video đứng đầu: {outperformer label}. Tương quan, không phải nguyên nhân. Unbox estimate · not YouTube data. |
| {label}: {a} of {b} top videos vs {c} of {d} others · more common among top videos (provisional) | {label}: {a} trên {b} video đứng đầu, so với {c} trên {d} video còn lại · hay gặp hơn ở các video đứng đầu (provisional) |
| Evidence: {titles} | Bằng chứng: {titles} |
| {tried} traits tried, {n} more common among top videos (significance corrected for {tried} tries, {shuffles} shuffles). | {tried} dạng đã thử, {n} dạng hay gặp hơn ở các video đứng đầu (đã chỉnh theo {tried} lần thử, {shuffles} lần xáo). |
| No trait is clearly more common among top videos ({tried} tried). | Không dạng nào hay gặp hơn rõ ở các video đứng đầu ({tried} dạng đã thử). |
| {n} videos have no ratio and are not compared. | {n} video không có tỷ lệ và không được so. |
| Limits | Giới hạn |
| No long-form videos were found. | Không thấy video dài. |
| {a} of {b} videos have no public view count. | {a} trên {b} video không có lượt xem công khai. |
| Only {a} of {b} videos have an exact upload date, so the first upload date is the earliest of those. | Chỉ {a} trên {b} video có ngày đăng chính xác, nên lần đăng đầu lấy ngày sớm nhất trong số đó. |
| Views relative to the usual level: left out {list}. | Lượt xem so với mức thường ngày: để ngoài {list}. |
| length unknown | chưa rõ thời lượng |
| views hidden or unknown | lượt xem bị ẩn hoặc chưa rõ |
| under {days} days old or age unknown | chưa đủ {days} ngày hoặc chưa rõ tuổi |
| channel below the minimum | kênh dưới mức tối thiểu |
| too close to the start or end of the history | quá sát đầu hoặc cuối lịch sử kênh |
| usual level under {n} views | mức thường ngày dưới {n} lượt xem |
| Views read without an API key are rounded by YouTube, so ratios are approximate. | Lượt xem đọc khi không có API key bị YouTube làm tròn, nên tỷ lệ là gần đúng. |
| Livestreams and premieres are not told apart from other videos, and a premiere's first days can move a usual level. | Livestream và premiere không được tách khỏi các video khác, và những ngày đầu của một premiere có thể làm mức thường ngày dịch. |
| Counts from public data. Unbox estimate · not YouTube data. | Số đếm lấy từ dữ liệu công khai. Unbox estimate · not YouTube data. |

Usual-level reasons that this block prints when the part is not measured, with the same numbers:

| English | Vietnamese |
|---|---|
| Not measured: no video has a known date, so videos under {days} days cannot be told apart. Set YOUTUBE_API_KEY to read exact dates. | Not measured: không video nào có ngày đã biết, nên không tách được video chưa đủ {days} ngày. Đặt YOUTUBE_API_KEY để đọc ngày chính xác. |
| Not measured: {n} eligible long-form videos older than {days} days, {need} needed. | Not measured: {n} video dài đủ điều kiện và cũ hơn {days} ngày, cần {need}. |
| Not measured: no reference time was given, so video ages are unknown. | Not measured: không có mốc thời gian tham chiếu, nên không rõ video đã bao nhiêu ngày. |
| Not measured: {n} long-form videos, {need} needed. | Not measured: {n} video dài, cần {need}. |
| Not measured: {top} top videos and {rest} others, {needTop} and {needRest} needed. | Not measured: {top} video đứng đầu và {rest} video còn lại, cần {needTop} và {needRest}. |
| No long-form videos | Không có video dài |

"Đứng giữa" in this section is the median (the middle value), not the average. The 25th percentile length is the length about a quarter of the videos are shorter than. The 75th percentile length is the length about three quarters of the videos are shorter than. Those two sentences name the lengths. They are not the Keep-line phrase "Nằm trong một phần tư video ngắn nhất của kênh", which names a video shorter than the 25th percentile length.

## Wording rules

The Vietnamese says what the English says. It does not add a cause, a promise, a prediction of views or revenue, or a viral score. It does not use a Vietnamese wording of the banned English words in CONTRIBUTING rule 3 (no "công thức", no "đảm bảo", no "điểm viral", no claim that something makes a video do well). "Điều làm kênh của bạn trông giống kênh này" is the existing look-alike claim, not a claim about views. Correlation stays correlation: "thấy ở N trên M", "hay gặp hơn", never "nhờ đó mà nhiều lượt xem".

## Files the implementation would edit

After "duyệt spec", and not in this pull request:

- `src/report/html.ts` — both blocks, the radios, the print rule, and the Vietnamese Evidence sections from `report.teardown`
- `src/report/timeline-svg.ts` — the captions, once per language
- `src/report/headline.ts` — Vietnamese templates next to the English ones
- `src/report/unlock.ts` — Vietnamese unlock sentences, same codes
- a new `src/report/wording.ts` — the glossary as data, keyed by the ids above
- `src/report/build.ts` — only if a number is not already stored as a field; no change to what is measured, and no renamed JSON key
- `src/cli.ts` — `--lang` only
- `test/report.test.ts` — extend the HTML safety test, and add the cases below

Unchanged by that work: `src/report/save.ts` (same path, one file), `src/report/card.ts`, `src/teardown.ts`, `src/config.ts`, `src/explain.ts`, README, ROADMAP.md, docs/PRD.md. Language does not change a threshold, so `src/explain.ts` does not need a new entry for this issue.

PR #76 (issue #9) is open and edits `src/cli.ts`, `src/config.ts` and `src/explain.ts`. Implementation of this issue must not start in parallel on those files. The `--lang` flag waits until that pull request is merged, or the implementation stays off all three. The report files are not in PR #76. They are still a usual place for two branches to collide (AGENTS.md), so the implementation branch merges `main` as soon as `main` moves.

## Tests the implementation adds

On fictional fixtures, not in this pull request:

1. The HTML contains both language blocks, exactly one checked radio, no `<script`, no external `src`, and the same CSP meta. A hostile title is escaped in both blocks.
2. Default and `--lang en` check English. `--lang vi` checks Vietnamese. `--lang` with any other value writes an English error, returns 2, and does not write a report. The test treats 2 as the code a bad `--top` already returns.
3. Every number, date and ratio that appears in the English block appears with the same digits in the Vietnamese block. View grouping stays `en-US`.
4. Channel names and video titles are the same strings in both blocks.
5. The Vietnamese block contains the English commands and `YOUTUBE_API_KEY`, and does not contain the banned claims above.
6. A Keep line from a known trait id uses the glossary phrase. A fixture that emits an id missing from the glossary fails.
7. The `not-english` line is still about titles, in both languages.
8. Same snapshot and same `--lang` produce byte-identical HTML. The locale is not consulted.
9. The hidden language is not shown in print. The test reads the print stylesheet, including the two `display: none` rules with `!important`. Reading only the screen CSS does not pass this test.
10. Weekday names. A fictional fixture dates uploads on a known UTC weekday. The English name and the Vietnamese name both come from that date's `getUTCDay()` index (0 Sunday through 6 Saturday), and the Vietnamese name is the glossary row for that index. The machine locale is not used.
11. Size. The HTML spec writes the target as under 1 MB for 5 channels of 500 videos. This check is stricter than that sentence, and it does not loosen it. It measures one bilingual HTML file, and that file must stay under 1 MB. The fixtures are the fictional ones that spec's tests name, `examples/channels/flat-channel.json` and `examples/channels/small-channel.json`, and a fictional channel of 500 long-form videos built in the test the same way `test/report.test.ts` builds a channel. No 500-video file is committed. One HTML file is one channel, so the measured file is one bilingual file for that 500-video channel. If a file is over 1 MB, the implementation pull request states the size in bytes. It does not add a script and does not drop a language.
12. Evidence. In the Vietnamese block, a line's `<details>` uses "và còn {n} nữa" when the English list says "and {n} more", and the same title and the same ratio digits. The Vietnamese block contains the heading "Bằng chứng" and "Nhiều lượt xem nhất", and does not contain the English heading "Most viewed". The English block still contains "Most viewed".
13. Every H3 phrase in the glossary starts with a lowercase letter, so it continues "{a} video {phrase}". A phrase that starts with a capital fails.

## Open questions

These are not decided by the issue or the docs. The recommendations above stand until the maintainer says otherwise.

1. Markdown stdout, JSON string values, the share card and `explain` stay English. The Vietnamese Evidence sections are part of the HTML file only.
2. The title-frame slot tokens stay as computed inside the pattern. They are part of the measured pattern, mixed with the channel's words.
3. `Not measured`, `outperformer`, `(provisional)` and `Unbox estimate · not YouTube data` stay English tokens, as in README.vi. The three column headings are Giữ lại, Thay đổi để khác biệt, and Làm tiếp theo.
