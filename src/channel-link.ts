/** Reader-facing channel name, handle and YouTube URL. The channel id stays internal. */

export interface ChannelIdentity {
  id: string;
  title: string;
  handle?: string;
  url?: string;
}

const HANDLE = /^[\w.-]{3,30}$/;
const CHANNEL_ID = /^UC[\w-]{22}$/;

/** The @handle without the leading @, when the snapshot has one. */
export function channelHandle(channel: Pick<ChannelIdentity, "handle" | "url">): string | undefined {
  const raw = channel.handle?.trim().replace(/^@/, "");
  if (raw && HANDLE.test(raw) && !CHANNEL_ID.test(raw)) return raw;
  const fromUrl = channel.url?.match(/youtube\.com\/@([\w.-]+)/i)?.[1];
  if (fromUrl && HANDLE.test(fromUrl) && !CHANNEL_ID.test(fromUrl)) return fromUrl;
  return undefined;
}

/** YouTube page for the channel. A handle wins; otherwise the channel id URL. */
export function channelPageUrl(channel: ChannelIdentity): string {
  const handle = channelHandle(channel);
  if (handle) return `https://www.youtube.com/@${handle}`;
  return `https://www.youtube.com/channel/${channel.id}`;
}

/** What a report prints. A raw channel id is never the label. */
export function channelLabel(channel: ChannelIdentity): string {
  const handle = channelHandle(channel);
  const title = channel.title.trim();
  const name = title && title !== channel.id && !CHANNEL_ID.test(title) ? title : "";
  if (handle && name) return `${name} (@${handle})`;
  if (handle) return `@${handle}`;
  if (name) return name;
  return "YouTube channel";
}

/** Markdown link for the channel name or handle. */
export function channelMarkdown(channel: ChannelIdentity): string {
  return `[${channelLabel(channel)}](${channelPageUrl(channel)})`;
}
