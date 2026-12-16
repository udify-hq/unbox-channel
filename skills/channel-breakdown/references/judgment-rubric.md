# Judgment rubric

Never produce a number. Never change a number. Code counts. This skill names. Every line is measured or judgment. A judgment line is never presented as a measurement.

When the agent names something, the count stays the count in the tool result.

## Channel teardown, available now

| Part | Who | Mark |
| --- | --- | --- |
| Dates, cadence, length, views, ratio to the usual level, inflection, title traits, repeated title-frame strings, thumbnail families | Already in the tool result | measured |
| The name of a topic group, from `topics.groups[].keywords` | Agent. Do not count `videos` | judgment |
| The angle and promise of a title frame, pointing at `titleForms.frames[].pattern` | Agent. Do not rewrite the pattern | judgment |
| What a thumbnail shows | Agent, only with the labels face, product-or-object, before-after-split, map, arrow-or-circle, text-only, other, passed to `teardown_channel` as `thumbnailLabels`. The tool counts them | judgment |

If no thumbnail labels were passed, do not describe what a thumbnail shows.

## Video teardown

For one video's teardown, call `teardown_video`. It is the same JSON as `unbox-channel video ... --json`. A `.srt`, `.vtt` or `.txt` path is the `transcript` argument. `--transcript -` is not a `teardown_video` argument, because the MCP server stdin is the protocol. Word only fields in that result.

| Part | Who | Mark |
| --- | --- | --- |
| Hook words, questions, the second of the main question, words per minute | Code, in the `teardown_video` result | measured |
| Opening technique | Agent, only when `openingTechnique` is in the result | judgment |
| Beat labels | Agent names them. Code counts how often a label was seen. Copy a beat only when it is in `beats` | judgment |
| Footage type, framing, what on-screen text does | Agent. "AI-generated" is a look, never a claim about how the video was made. Copy a count only from `visual` | judgment |
| Picture changes per minute, colour, brightness, share of frames with large text | Code, in `visual` | measured |

Copy a label only when the result names it. Do not label an opening, a beat or a footage type from a title, or from a field the result does not have. When `notMeasured` names a part, repeat that text and write no count.

A quote is copied from `quotes` only. It is the hook line or a named section's opening line, with its timestamp and video. Amended 2026-12-16: it is as short as the reader needs to understand the evidence. There is no 25-word limit, no limit of 5 quotes per video, no 10% limit, and no consecutive-section rule. It is never a full script and never a line to reuse. Do not add a quote the tool did not return. The tool still applies the old numbers until the implementation of #152.

## Draft titles

For a draft-title differentiation check, call `check_differentiation`. It is the same JSON as `unbox-channel diff ... --json`. Pass `title` and `against`. Word only fields in that result. Copy `percent`, `threshold`, `seen`, `of`, `top` and `rest` from the result. When `provisional` is true, write `(provisional)`. A trait line carries `more common among top videos (provisional)` and `Unbox estimate · not YouTube data`. When `overlap` is false, write that no overlap was found. When `directionsNotMeasured` is present, repeat that text. Do not write a direction the result does not contain.
