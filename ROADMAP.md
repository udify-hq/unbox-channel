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
| 0.6.0 | The UX review of 0.5.3: an easier report (patterns only, In short, Script structure, each fact once, empty sections hidden, Evidence as tables), Your channel in the HTML report, and in the extension a Vietnamese panel, recent reports, compare channels, one video and My channel. |
| 0.6.1 | Report wording fixes (draft titles, single-word topics, sign-offs, Vietnamese visual lines), Script structure inside Channel blueprint after Opening, the channel picture in the extension panel (#265), the extension report leaves out the in-report Download / Share menu (#263), and fixes from testing the extension on real channels: compare, channels with many Shorts, This video and Vietnamese reports (#266). |

## Now

- **Calibration** on more channels and niches on the maintainer's machine. Issue #17 is not finished, and the "provisional" marks stay.

## Later

- **Candidate, not decided: `watch`** (#30). Re-runs the teardown of saved reference channels when the user types it; no background process.
- Draft script check against reference channels.
- Calling the Unslop engine directly instead of copied code.
