# Roadmap

Where Unbox is going, in order. The reasons and the requirements for each item are in [docs/PRD.md](docs/PRD.md). Each item links its spec in `design/specs/` when it has one.

Last updated: 2026-12-21. There are no dates here on purpose: items ship when their tests pass, and the order is the commitment.

## Shipped

Release notes from 0.5.1 on are in [CHANGELOG.md](CHANGELOG.md). The full text of every shipped item before 2026-12-21 is in [design/roadmap-history.md](design/roadmap-history.md).

| Release | What it added |
|---|---|
| 0.1.0 | The `channel` command: most viewed and newest long-form videos, views relative to the channel's usual level. |
| 0.2.0 | Outperformer label (provisional), top videos vs the rest, length, title forms and frames, topic groups, inflection point, thumbnail measures, the HTML report and the share card. |
| 0.3.0 | `explain`, up to 5 channels side by side, upload cadence, the MCP server, agent skills and the Claude Code plugin, the Vietnamese HTML report, the breakdown (keep, change, what not to copy), video teardown, next video ideas, your channel next to the reference, viewer comment themes, the title differentiation check. |
| 0.4.0 | Plain-language copy and the full Vietnamese report, few-video mode, headlines that lead with a finding. |
| 0.5.0 | The reverse-engineering report (what drives views, channel playbook, Next Video Blueprint, Build Your Channel Blueprint), Channel DNA, opening hooks, Viewer Insights, Opportunity Gaps, what changed since the last run, small-channel tiers. |
| 0.5.1 | Live-test fixes: copy buttons, PDF export, comment reading; report quality (catchphrases, hooks, drafts, prompts). |
| 0.5.2 | Says why a public storyboard or preview image was not read. |
| 0.5.3 | The Chrome extension loads again; a no-key run keeps going when the public feed fails. The extension is on the [Chrome Web Store](https://chromewebstore.google.com/detail/unbox-channel/benjnmihbcnkngplhhhdldedhbdhldba). |

## Now

From the UX review of 0.5.3, approved by the maintainer on 2026-12-21:

1. **Easier report.** Title drafts that read as sentences, comment themes with the viewer's own question, no greeting phrases under What not to copy, numbers with their meaning, one "not measured" line at the end, a 3-line summary at the top.
2. **Short CLI help, API key link, store link** (on main, #248). `--help` on one screen and `<command> --help` for details; the partial-read banner links to Options, which explains how to get a key.
3. **Panel in Vietnamese.** The panel follows the browser language and remembers the choice.
4. **Each fact once in the report** (spec approved: see design/specs): one "This channel" block, empty sections hidden, Evidence drawn as tables and closed, the Data table closed.
5. **Recent reports in the panel** (spec approved: see design/specs).

## Next

- **Compare channels, my channel and one video in the extension** (spec approved: see design/specs).
- **Calibration** on more channels and niches on the maintainer's machine. Issue #17 is not finished, and the "provisional" marks stay.

## Later

- **Candidate, not decided: `watch`** (#30). Re-runs the teardown of saved reference channels when the user types it; no background process.
- Draft script check against reference channels.
- Calling the Unslop engine directly instead of copied code.
