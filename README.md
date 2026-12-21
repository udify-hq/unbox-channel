# Unbox: Channel Teardown

**English** · [Tiếng Việt](docs/readme/README.vi.md)

[![npm version](https://img.shields.io/npm/v/unbox-channel?style=flat-square)](https://www.npmjs.com/package/unbox-channel) [![npm downloads](https://img.shields.io/npm/dm/unbox-channel?style=flat-square)](https://www.npmjs.com/package/unbox-channel) [![CI](https://img.shields.io/github/actions/workflow/status/udify-hq/unbox-channel/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/udify-hq/unbox-channel/actions/workflows/ci.yml) [![license](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE) [![sister project: unslop-channel](https://img.shields.io/badge/sister_project-unslop--channel-8A2BE2?style=flat-square)](https://github.com/udify-hq/unslop-channel) [![unbox-channel MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/udify-hq/unbox-channel/badges/score.svg)](https://glama.ai/mcp/servers/udify-hq/unbox-channel)

**Break down a public YouTube channel from its public pages — free, local, zero API keys.**

![HTML report for the fictional channel Volt Bench Repairs: Channel DNA card, 30-second opening comparison, and Next Video and Channel Blueprint tabs](.github/assets/report-v050.png)

<sub>HTML report from this build, on a fictional channel. Current release: 0.5.3.</sub>

## What you get

- **See what top videos have in common.** Topics, title patterns, length, thumbnails, cadence, and 30-second hooks, including storytelling openings. Videos under 7 days old stay out of the bottom hook group and the views-drop note. Adapts to small and large public channels, with clear sample-size notes when a channel has few videos.
- **Read your audience from comments.** Viewer questions, video requests, what viewers love, and gaps against a reference channel.
- **Turn insights into action in 1 click.** 3 draft titles that follow the channel's measured title frame, a video production prompt, and a Channel Blueprint whose launch slots carry a working title.
- **100% real numbers, free and local.** No API keys, no AI-invented stats, and a note of what changed since your last run.

## Three ways to use it

### 1. Chrome extension

Best if you want one click on a YouTube channel page. Open the channel, then start the breakdown from the side panel.

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/unbox-channel/benjnmihbcnkngplhhhdldedhbdhldba).

<details>
<summary>Build it from source instead</summary>

```bash
npm run build:extension
```

In Chrome, open `chrome://extensions`, turn on Developer mode, choose Load unpacked, and select `dist-extension/chromium`.

</details>

### 2. AI assistant

Paste this into Claude, Cursor, or another MCP client, then ask for a channel breakdown:

```json
{
  "mcpServers": {
    "unbox-channel": {
      "command": "npx",
      "args": ["-y", "unbox-channel", "mcp"]
    }
  }
}
```

Claude Code can also install the plugin:

```text
/plugin marketplace add udify-hq/unbox-channel
/plugin install unbox-channel@unbox
```

### 3. Command line

<a id="try-it"></a>

```bash
npx unbox-channel @handle
```

Node 22 or later. The HTML report opens when the run finishes, in English and Vietnamese.

## More

- [Reference](docs/reference.md) — commands, flags, MCP tools, and how each number is computed. Visual style says why a storyboard was not read when YouTube asks for a bot check, an age check, or a sign-in.
- [Roadmap](ROADMAP.md)
- [Requirements](docs/PRD.md)
- [Contributing](CONTRIBUTING.md)

Apache-2.0. Not affiliated with YouTube or Google.
