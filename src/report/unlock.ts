import type { ChannelTeardown } from "../teardown.ts";

/**
 * Every "Not measured" carries a reason code; this registry gives each code its unlock action,
 * or "Nothing for you to do" (spec: design/specs/2026-12-07-html-report.md, section 4).
 */

const REPO_URL = "https://github.com/udify-hq/unbox-channel";
export const README_API_KEY = `${REPO_URL}#try-it`;

/** Drop the org URL from a report string. An empty constant means this bundle already omitted it. */
export function withoutOrgLinks(text: string): string {
  if (!README_API_KEY) return text;
  const anchor = `<a href="${REPO_URL}" rel="noopener noreferrer">Unbox</a>`;
  return text.replaceAll(anchor, "Unbox").replaceAll(`: ${README_API_KEY}`, "").replaceAll(README_API_KEY, "").replaceAll(REPO_URL, "");
}

/**
 * In the extension the key is saved in Options, not set as an environment variable,
 * so its reports say where to add it. The CLI keeps its own wording.
 */
export function forExtension(text: string): string {
  return withoutOrgLinks(text)
    .replaceAll("Set YOUTUBE_API_KEY (free) to read exact dates", "Add a free YouTube API key in Options to read exact dates")
    .replaceAll("Đặt YOUTUBE_API_KEY (miễn phí) để đọc ngày chính xác", "Thêm API key YouTube miễn phí trong Tùy chọn để đọc ngày chính xác")
    .replaceAll("Set YOUTUBE_API_KEY (free)", "Add a free YouTube API key in Options")
    .replaceAll("Đặt YOUTUBE_API_KEY (miễn phí)", "Thêm API key YouTube miễn phí trong Tùy chọn")
    .replaceAll("Set YOUTUBE_API_KEY", "Add a YouTube API key in Options")
    .replaceAll("Đặt YOUTUBE_API_KEY", "Thêm API key YouTube trong Tùy chọn");
}

function withReadme(lead: string): string {
  return README_API_KEY ? `${lead}: ${README_API_KEY}` : lead;
}

export const UNLOCK = {
  "no-dates": () => withReadme("Set YOUTUBE_API_KEY (free) to read exact dates"),
  "few-dated": () => withReadme("Set YOUTUBE_API_KEY (free) to read exact dates"),
  "too-recent": (t?: ChannelTeardown) => `Run again later, when ${t?.usualLevel.excluded.tooRecentOrAgeUnknown ?? "more"} more videos pass 28 days.`,
  "channel-small": () => "Nothing for you to do: the channel has too few videos for this.",
  "few-top": () => "Nothing for you to do: too few videos stand above the usual level to compare.",
  "no-transcript": () => "Give a transcript file: unbox video <id> --transcript file.srt",
  "captions-locked": () => "Install Chrome or Chromium; Unbox reads the transcript panel with it.",
  "could-not-fetch": () => "Try again later; Unbox does not retry after a refusal.",
  "few-thumbnails": () => "Nothing for you to do: too few thumbnails could be read.",
  "needs-agent": () => "Run it from Claude Code or another agent with the Unbox skill.",
  "not-english": () => "Nothing for you to do yet: other languages come later.",
  "no-reference-time": () => "Nothing for you to do from the command line; a library caller passes the time the data was read.",
  calibration: () => "Nothing for you to do: changes after calibration.",
} as const;

export type NotMeasuredCode = keyof typeof UNLOCK;

export function unlock(code: NotMeasuredCode, t?: ChannelTeardown): string {
  return UNLOCK[code](t);
}

/** The same codes, in Vietnamese. The URL, the command and YOUTUBE_API_KEY stay as in English. */
export const UNLOCK_VI = {
  "no-dates": () => withReadme("Đặt YOUTUBE_API_KEY (miễn phí) để đọc ngày chính xác"),
  "few-dated": () => withReadme("Đặt YOUTUBE_API_KEY (miễn phí) để đọc ngày chính xác"),
  "too-recent": (t?: ChannelTeardown) => `Chạy lại sau, khi thêm ${t?.usualLevel.excluded.tooRecentOrAgeUnknown ?? "more"} video đủ 28 ngày.`,
  "channel-small": () => "Không có việc gì bạn cần làm: kênh không đủ video cho phần này.",
  "few-top": () => "Không có việc gì bạn cần làm: chưa đủ video đứng trên mức thường ngày để so.",
  "no-transcript": () => "Đưa một file bản chép lời: unbox video <id> --transcript file.srt",
  "captions-locked": () => "Cài Chrome hoặc Chromium; Unbox đọc khung bản chép lời bằng trình duyệt đó.",
  "could-not-fetch": () => "Thử lại sau; Unbox không thử lại sau khi bị từ chối.",
  "few-thumbnails": () => "Không có việc gì bạn cần làm: không đọc được đủ thumbnail.",
  "needs-agent": () => "Chạy từ Claude Code hoặc một agent khác có skill của Unbox.",
  "not-english": () => "Chưa có việc gì bạn cần làm: đo các ngôn ngữ khác của tiêu đề sẽ có sau.",
  "no-reference-time": () => "Không có việc gì bạn làm từ dòng lệnh; bên gọi thư viện truyền thời điểm dữ liệu được đọc.",
  calibration: () => "Không có việc gì bạn cần làm: phần này đổi sau khi hiệu chỉnh.",
} as const;

export function unlockVi(code: NotMeasuredCode, t?: ChannelTeardown): string {
  return UNLOCK_VI[code](t);
}
