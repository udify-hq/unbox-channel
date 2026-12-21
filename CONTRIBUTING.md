# Contributing

Thanks for helping. Unbox is only useful if creators can trust the numbers and if it never turns into a copying tool, so most rules here protect those two things.

Coding agents and contributors: the workflow (issues, specs, tests first, calibration, review) is in [AGENTS.md](AGENTS.md).

## Ground rules

1. **Numbers are computed by code.** A teardown is a pure function: a channel snapshot in, numbers and evidence out. No network and no model calls inside `src/teardown.ts` or `src/signals/`. A language model may word a result; it never produces the number.
2. **Every signal ships with a test that shows where it must stay quiet.** For example, a channel with too few videos, or a pattern seen in one video only. Results say how often a pattern was seen ("seen in 4 of 10").
3. **Correlation, never cause.** Results describe what top videos have in common, not what makes a video do well. How often a pattern recurs is a count ("seen in N of M"), never a prediction; recurrence levels are not required next to that count. A label shown before calibration keeps provisional: true on the stored field. Printed sentences do not need "provisional" next to that label, and the note lives in "About these numbers". Views relative to a channel's usual level are labelled "Our estimate, not YouTube's numbers." (the footer may keep "Unbox estimate · not YouTube data"). Do not use "clone", "copy what works", "viral score", "safe", "guaranteed", "secret" or "formula", and do not say a feature "makes" a video perform. Headings and UI copy may use plain creator phrasing such as "what works" in English and "Công thức kéo view" in Vietnamese. The analysis under those headings stays grounded in measured channel data and does not promise views, revenue, or a guaranteed result. Amended 2026-12-20.
4. **No copying.** Output quotes another creator's transcript only as evidence: one whole sentence, the sentence containing the hook or the opening line of a named section, each with its timestamp and video. Amended 2026-12-16: there is no model and no number, and no numeric limit, including no limit of 10 consecutive words on a description excerpt and no limit of 2 excerpts. A quote is never a full script and is never offered as a line to reuse. Only a Keep line carries a transcript quote. The maintainer accepted the copyright risk (PRD principle 8). An R10 comment excerpt is the sentence that carries the theme and shows no author name. An @handle or a URL to a user's channel inside the comment is shown as "@…". A theme name is still 1 to 10 words, and a video's public title is shown only to identify the video. Other people's transcripts and preview frames are kept only in the user's local cache, for 7 days; never in the repository, fixtures or reports, and reports never contain their images.
5. **Public data, read politely.** Unbox reads public pages and the official API when a key is given. It never downloads video or audio, signs in, fakes a token or rotates proxies. When YouTube refuses, it stops and says so.
6. **Fixtures are fictional.** Never commit real channel data, private scripts, analytics or credentials. Use invented channels and `*.example` URLs.
7. **English** for code, docs, skills and error messages. Translations of the README are welcome under `docs/readme/`.

## Development

The built package (`dist/`) runs on Node 22 or later (Node 20 reached end of life in April 2026). Development needs Node 22.18 or later, because `npm test` and the tests run the TypeScript sources directly.

```bash
npm install
npm test            # Node 22.18+ (tests run the TypeScript directly)
npm run typecheck
npm run build
node dist/cli.js channel --from examples/channels/outliers-channel.json
```

Thresholds live in `src/config.ts`. If you change how a signal is computed, update its entry in `src/explain.ts` in the same pull request.

## Releasing (maintainers)

A release is its own pull request that changes only the version: `version` in `package.json` and `package-lock.json`, `VERSION` in `src/version.ts`, and the top-level `version` and `packages[0].version` in `server.json` (a test checks `src/version.ts` and both `server.json` versions against `package.json`), plus the README status line and ROADMAP.md. The first release also removes `"private": true` from `package.json`. A release pull request is merged only with the maintainer's explicit consent: in `grok` mode the maintainer approves it in chat with the Grok bot, naming the exact head commit SHA, and the bot squash-merges with `--match-head-commit <sha>` (no approval comment under the maintainer's GitHub account); in `claude` mode they reply "duyệt" in the project chat or pick the approve option on Claude's decision card (see AGENTS.md > Pipeline mode).

When it lands on `main`, the Publish workflow (`.github/workflows/publish.yml`) runs the checks, installs the packed package and runs it on the example channel, then publishes to npm with provenance and creates the tag `v<version>` and its GitHub release, with notes generated from the pull requests merged since the previous release. Before any of that it checks that the version in `package-lock.json` and `src/version.ts` agrees with `package.json`. It publishes nothing while `package.json` is private or when that version is already on npm. It needs no token secret: it publishes through npm trusted publishing (OIDC), as Unslop does.

Trusted publishing is set on an existing package, so before the first release the maintainer, once, from their own machine:

1. Publishes a placeholder so the package exists: in an empty folder, `npm init -y`, set `"name": "unbox-channel"` and `"version": "0.0.0-stage"`, then `npm publish --tag stage`.
2. On npmjs.com, package `unbox-channel` > Settings > Trusted publishing: GitHub Actions, owner `udify-hq`, repository `unbox-channel`, workflow `publish.yml`, no environment. npm drops a new trusted-publishing setting that has no successful publish within 2 days, so do this just before merging the release pull request.

The same workflow lists that version on the official MCP Registry. It signs in with GitHub OIDC and stores no token, and it skips the registry when that version is already listed. A manual run lists a version that is already on npm; the npm job then leaves the published package, the tag and the GitHub release as they are.
