/**
 * The name a downloaded report is saved under: "unbox-" and the channel, the video or the compared channels,
 * so two downloads do not overwrite each other. Letters of any language are kept; anything else becomes "-".
 */
const slug = (text: string): string =>
  text
    .normalize("NFC")
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?youtube\.com\//, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

export function reportFileBase(report: { channel: string; video?: string; compared?: number }): string {
  if (report.video) return `unbox-video-${slug(report.video) || "video"}`;
  if (report.compared !== undefined) {
    const names = report.channel.split(",").map((name) => slug(name)).filter(Boolean);
    return names.length > 0 ? `unbox-compare-${names.join("-vs-")}` : "unbox-compare";
  }
  const name = slug(report.channel);
  return name ? `unbox-${name}` : "unbox-breakdown";
}
