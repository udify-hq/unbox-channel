# Wording

Read this before writing a sentence about one video. The digits in a sentence are copied from the tool result.

## Banned

Do not use these words or phrases:

- clone
- copy what works
- viral score
- safe
- guaranteed
- secret
- formula
- what works
- makes

"makes" here means do not say a feature makes a video perform. Do not predict views or revenue.

## Allowed

- Correlation, not cause.
- Copy `views`, `durationSeconds`, `publishedAt`, `ratio` and `usualLevel` only when that field is on the video object in the tool result.
- When `outperformer` is true, write `outperformer (provisional)` next to the copied ratio, and write `Unbox estimate · not YouTube data`.
- A ratio and a usual level carry `Unbox estimate · not YouTube data`. A view count that is not a ratio does not.
- When the video has no ratio, do not write one. Say that views relative to the usual level are not in the result for that video.
- Copy `hook.words`, `hook.questions`, `hook.youYour`, `hook.numbers` and `hook.mainQuestionSeconds` only when that field is in the tool result. Copy a beat's `startSeconds`, `share`, `lengthSeconds` and `lengthWords`, and a pace `wordsPerMinute`, the same way. When `estimatedFromWordCount` is true, write `estimated from word count`. When the field is absent, write nothing for it.
- Copy a visual-style count from `visual` only: `changes`, `perMinute`, `frames`, `largeText.count`, `largeText.of`, and a footage, framing or text-role `count` and `of`. When `visual.measured` is false, repeat `visual.notMeasured` and write no count. Footage, framing and text role are judgment.
- A quote is copied from `quotes` only. It is the hook line or a named section's opening line, with its timestamp and video. Amended 2026-12-16: it is as short as the reader needs to understand the evidence. There is no 25-word limit, no limit of 5 quotes per video, no 10% limit, and no consecutive-section rule. It is never a full script and never a line to reuse. Do not add a quote the tool did not return. The tool still applies the old numbers until the implementation of #152.
- When `notMeasured` names a part, repeat that text and write no count for it.
- Repeat "seen in N of M" only by copying N and M from number fields. This result has no per-video pattern count. Do not invent one.
- Recurrence levels (high, medium, low) are not in this result. Do not assign one. When a later result includes a level, print it next to its seen-in count and mark it (provisional).
- Say group, never cluster, if you name a topic group the video's channel result already has.
- `unbox-channel share` draws the card. The card shows no views, ratios or outperformer labels. Do not type those figures onto a card.
- Mark a judgment line with the word judgment. A title is public text used to identify the video, not a judgment about why it was watched.
