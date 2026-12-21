/**
 * Help text. `--help` prints the short page; `<command> --help` prints that command's options and details.
 */
import { CHANNELS } from "./config.ts";
import { THUMBNAIL_LABELS } from "./signals/thumbnails.ts";
import { VERSION } from "./version.ts";

export const HELP = `Unbox: Channel Teardown ${VERSION}

Break down a public YouTube channel from its public pages. Every number is computed on this machine.

Start here:
  unbox-channel @handle                            Break down one channel and open the HTML report.

Usage:
  unbox-channel <channel>                          The default command is the breakdown.
  unbox-channel breakdown <channel>                Picks up to 10 videos, reads those videos' transcripts and
  unbox-channel breakdown --from <snapshot.json>   preview frames, then writes the HTML report. Options: --drop, --add,
                                                   --more, --confirm, --json, --format chat, --mine <snapshot.json>,
                                                   --lang en|vi, --html <file>, --no-open, --agent-labels <file.json>.
  unbox-channel channel <channel...>               One teardown per channel, up to ${CHANNELS.maxPerRun} channels side by side.
  unbox-channel channel --from <snapshot.json>     The same, from saved snapshots. Options: --top <n>, --json, --html.
  unbox-channel video <id or watch URL>            One video's hook, structure, pace and visual style.
  unbox-channel diff --title "..."                 Checks draft titles against saved breakdowns.
  unbox-channel share                              Makes a share card from the last report.
  unbox-channel explain [signal]                   Prints how each number is computed.
  unbox-channel mcp                                MCP server: teardown_channel, explain_signal, break_down_channel,
                                                   teardown_video, check_differentiation.
  unbox-channel setup                              Checks Node, Chrome and whether YOUTUBE_API_KEY is set.
  unbox-channel --version

Run unbox-channel <command> --help for a command's options and details.

Reads public data only: the channel's feed and public uploads list (or the YouTube Data API
when YOUTUBE_API_KEY is set), each video's public thumbnail, and storyboard sheets from i.ytimg.com.
Thumbnails and storyboard sheets are kept in the local cache for 7 days and never written anywhere else.
No video or audio is downloaded. Nothing is sent anywhere else.
`;

const COMMAND_HELP: Record<string, string> = {
  breakdown: `Usage:
  unbox-channel <channel> [--drop <n>] [--add <video>] [--more <n>] [--confirm] [--json] [--format chat] [--mine <snapshot.json>] [--lang en|vi] [--html <file>] [--no-open] [--agent-labels <file.json>]
  unbox-channel breakdown <channel> [--drop <n>] [--add <video>] [--more <n>] [--confirm] [--json] [--format chat] [--mine <snapshot.json>] [--lang en|vi] [--html <file>] [--no-open] [--agent-labels <file.json>]
  unbox-channel breakdown --from <snapshot.json> [--drop <n>] [--add <video>] [--more <n>] [--confirm] [--json] [--format chat] [--mine <snapshot.json>] [--lang en|vi] [--html <file>] [--no-open] [--agent-labels <file.json>]

Options:
  --json      Print JSON instead of Markdown.
  --format chat  Print the fixed chat summary on stdout. Only the breakdown accepts it, and only the value chat.
  --lang en|vi  Which language is checked when the HTML report opens (default en). Both languages are in the one file.
  --html <file>  Also write a copy of the HTML report to this file.
              With several channels, one copy per channel: the channel id is added before the extension.
  --no-open   Write the HTML report and do not open it.
  --agent-labels <file.json>  Script skeleton, emotional premise, signature labels, and keep flags for the breakdown.
              A keep flag may set "hook" to true. The command counts them. It does not invent a label.

breakdown prints the videos for a channel breakdown, then reads those videos' transcripts and prints what drives views, the channel playbook, and next video ideas. --agent-labels gives the caller file for the script skeleton, the emotional premise, signature labels and keep flags. A file that is not that shape exits 2 before a snapshot is loaded. --format chat prints the fixed chat summary on stdout when the run finishes. The channel teardown, the selection list, the transcript sources and the progress lines go to stderr. The summary is English. The share-card PNG is written next to the report JSON, with the channel name hidden. After the transcript walk, it reads those videos' public storyboard preview frames, unless that walk stopped on a refusal. The default command is the breakdown. It takes one channel, or one snapshot with --from. --drop removes that position in the printed list (positions start at 1). Repeated --drop refers to the list before those drops. --add takes an 11-character video id or a watch URL and appends it. --more <n> adds that many videos: the next most viewed in the last 12 months, then the next newest. --confirm prints the list and exits before the transcript read. --json prints the breakdown JSON, and the list goes to stderr. The JSON file is written under this machine's cache, and its path is printed. The file contains no transcript and no image. The HTML report is written too, and its path is printed. It opens unless --no-open or --json is set. --mine <snapshot.json> adds that channel as a column next to this reference. It takes one snapshot file and does not fetch a live channel.

When the snapshot was not read with an API key and some long-form videos have no exact date, breakdown names those public video pages, reads them, and then prints the list. If YouTube refuses, it stops and does not retry.

The HTML report is saved on this machine, in Unbox's cache folder, and its path is printed. The breakdown opens that file.
`,
  channel: `Usage:
  unbox-channel channel <channel...> [--json] [--top <n>] [--lang en|vi] [--html <file>] [--thumbnail-labels <file.json>] [--comment-theme-names <file.json>]
  unbox-channel channel --from <snapshot.json> [--from <snapshot.json> ...] [--json] [--top <n>] [--lang en|vi] [--html <file>] [--thumbnail-labels <file.json>] [--comment-theme-names <file.json>]

Options:
  --json      Print JSON instead of Markdown.
  --top <n>   How many most viewed and newest videos to list (default 5).
  --lang en|vi  Which language is checked when the HTML report opens (default en). Both languages are in the one file.
  --html <file>  Also write a copy of the HTML report to this file.
              With several channels, one copy per channel: the channel id is added before the extension.
  --thumbnail-labels <file.json>  What each thumbnail shows, labelled by an agent: {"<video id>": ["face", ...]}.
              Labels: ${THUMBNAIL_LABELS.join(", ")}. Lines built from them are marked "judgment".
  --comment-theme-names <file.json>  A name for a comment keyword: {"<keyword>": "<name>"}. The name is marked "judgment".
              The command does not write a name.

Up to ${CHANNELS.maxPerRun} channels. With ${CHANNELS.minShared} or more, one column per channel and a summary row: "seen in N of M channels". One channel prints as before.

The HTML report is saved on this machine, in Unbox's cache folder, and its path is printed. The breakdown opens that file.
`,
  video: `Usage:
  unbox-channel video [<id or watch URL>] [--transcript <file|->] [--from <snapshot.json>] [--beats <file.json>] [--confirm] [--json]

video prints one video's hook, structure and pace, then a visual style section from public storyboard preview frames. Give an 11-character video id or a watch URL, or --transcript. --transcript <file> reads a .srt, a .vtt or a .txt file. --transcript - reads pasted text from stdin and has no timestamps. --from gives one snapshot: the channel id, the title, the duration and a transcript already on that video. --beats gives the beat names the caller already decided. --confirm skips the storyboard read. When a transcript fetch would run, --confirm prints the video id and the four transcript sources and exits before the read. When the transcript is a file or paste, --confirm does not exit, and the storyboard read is still skipped. A file or paste is not a transcript fetch. When the command has a video id, the public storyboard preview frames are still read, unless --confirm skips that read, or the transcript walk stopped on a refusal. --json prints the teardown JSON. The number file is written under this machine's cache, and its path is printed. The file contains no transcript, no quote and no image. Storyboard sheets from i.ytimg.com are kept in the local frame cache for 7 days.
`,
  diff: `Usage:
  unbox-channel diff --title "..." [--against <breakdown.json>] [--json]

diff checks one or more draft titles against saved breakdowns. --title repeats, once per draft. --against repeats, once per breakdown JSON file. With no --against, the newest breakdown JSON in the cache is used. The check reads those files and does not read YouTube. It writes no direction. --json prints the check JSON.
`,
  share: `Usage:
  unbox-channel share [--from <report.json>] [--angle "<one line>"] [--show-name] [--out <card.png>]

share makes a 1200×630 card (PNG) and a text version about what you learned, from the last report (or --from). The reference channel's name is hidden unless --show-name. The card shows no views, ratios or labels about the reference channel. Nothing is uploaded.
`,
  explain: `Usage:
  unbox-channel explain [signal]

explain prints how each number is computed and the thresholds it uses. Name a signal to print that one.
`,
  mcp: `Usage:
  unbox-channel mcp

mcp runs an MCP server on stdin and stdout. teardown_channel returns the same JSON as channel --json (one channel, or several, from arguments or --from snapshots) and does not write the HTML report. A later run of the same channel includes whatChanged when a previous local snapshot exists. explain_signal returns the same text as explain. break_down_channel writes the HTML report and the share-card PNG on this machine, returns the chat summary, and does not open a browser. teardown_video returns the same JSON as video --json. check_differentiation returns the same JSON as diff --json.
`,
  setup: `Usage:
  unbox-channel setup

setup checks Node, Google Chrome and whether YOUTUBE_API_KEY is set. It does not contact YouTube. The key's value is never printed.
`,
};

/** One command's help, or the short page for an unknown command. */
export function commandHelp(command: string | undefined): string {
  const body = command === undefined ? undefined : COMMAND_HELP[command];
  return body === undefined ? HELP : `Unbox: Channel Teardown ${VERSION}\n\n${body}`;
}
