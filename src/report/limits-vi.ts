import { USUAL_LEVEL } from "../config.ts";
import type { ChannelTeardown } from "../teardown.ts";
import { FEED_UNREAD } from "../ingest/upload-note.ts";

/**
 * Vietnamese sentences for teardown limits and snapshot notes.
 * English stays on the teardown, in Markdown and in JSON. A note that is not an Unbox sentence stays as stored.
 */

const LEFT_OUT: [RegExp, (n: string) => string][] = [
  [/^(\d+) Shorts?$/, (n) => `${n} ${n === "1" ? "Short" : "Shorts"}`],
  [/^(\d+) length unknown$/, (n) => `${n} chưa rõ thời lượng`],
  [/^(\d+) views hidden or unknown$/, (n) => `${n} lượt xem bị ẩn hoặc chưa rõ`],
  [/^(\d+) under (\d+) days old or age unknown$/, (n) => `${n} chưa đủ ${USUAL_LEVEL.minAgeDays} ngày hoặc chưa rõ tuổi`],
  [/^(\d+) videos? while the channel is below the minimum$/, (n) => `${n} video khi kênh dưới mức tối thiểu`],
  [/^(\d+) too close to the start or end of the history$/, (n) => `${n} quá sát đầu hoặc cuối lịch sử kênh`],
  [/^(\d+) usual level under (\d+) views$/, (n) => `${n} mức thường ngày dưới ${USUAL_LEVEL.minUsualLevel} lượt xem`],
];

const REASONS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^YouTube answered HTTP (\d+)\.$/, (m) => `YouTube trả lời HTTP ${m[1]}`],
  [/^YouTube's answer could not be read\.$/, () => "Không đọc được câu trả lời của YouTube"],
  [/^YouTube showed a consent or verification page instead of the video page\.$/, () => "YouTube hiện trang đồng ý hoặc xác minh thay cho trang video"],
  [/^the page has no transcript button$/, () => "trang không có nút bản chép lời"],
  [/^the browser automation library could not be loaded$/, () => "không tải được thư viện điều khiển trình duyệt"],
  [/^Google Chrome was not found on this machine$/, () => "không thấy Google Chrome trên máy này"],
  [/^YouTube showed a consent or verification page; run again with --show-browser to answer it$/, () => "YouTube hiện trang đồng ý hoặc xác minh; chạy lại với --show-browser để trả lời"],
  [/^the transcript panel stayed empty$/, () => "khung bản chép lời vẫn trống"],
  [/^YouTube serves these captions only to a browser, and the browser route is turned off$/, () => "YouTube chỉ đưa phụ đề này cho trình duyệt, và đường đọc bằng trình duyệt đang tắt"],
  [/^reading stopped after three failures in a row$/, () => "đã dừng sau ba lần đọc không được liên tiếp"],
  [/^the transcript is too short to be a script$/, () => "bản chép lời quá ngắn để thành lời thoại"],
  [/^no transcript came back$/, () => "không có bản chép lời trả về"],
];

function reasonVi(reason: string): string {
  for (const [pattern, say] of REASONS) {
    const match = reason.match(pattern);
    if (match) return say(match);
  }
  return reason;
}

function leftOutVi(list: string): string | undefined {
  const parts = list.split(", ");
  const out: string[] = [];
  for (const part of parts) {
    const hit = LEFT_OUT.find(([pattern]) => pattern.test(part));
    if (!hit) return undefined;
    const n = part.match(/^(\d+)/)?.[1];
    if (!n) return undefined;
    out.push(hit[1](n));
  }
  return out.join(", ");
}

function cacheAgeVi(age: string): string {
  if (age === "today") return "hôm nay";
  const days = age.match(/^(\d+) days? ago$/);
  if (!days) return age;
  return days[1] === "1" ? "cách đây 1 ngày" : `cách đây ${days[1]} ngày`;
}

function transcriptPartVi(part: string): string | undefined {
  let match = part.match(/^(\d+) from your files$/);
  if (match) return `${match[1]} từ file của bạn`;
  match = part.match(/^(\d+) from this machine's cache \(read within the last (\d+) days; run with --no-cache to read them again\)$/);
  if (match) return `${match[1]} từ bộ nhớ đệm trên máy này (đọc trong ${match[2]} ngày gần nhất; chạy lại với --no-cache để đọc lại)`;
  match = part.match(/^(\d+) from public caption tracks$/);
  if (match) return `${match[1]} từ phụ đề công khai`;
  match = part.match(/^(\d+) read from the video page in a hidden Chrome window$/);
  if (match) return `${match[1]} đọc từ trang video trong cửa sổ Chrome ẩn`;
  match = part.match(/^(\d+) have no captions$/);
  if (match) return `${match[1]} không có phụ đề`;
  match = part.match(/^(\d+) could not be read \((.+)\)$/);
  if (match) {
    const reasons = match[2]!.split("; ").map((piece) => {
      const row = piece.match(/^(\d+): (.+)$/);
      return row ? `${row[1]}: ${reasonVi(row[2]!)}` : piece;
    });
    return `${match[1]} không đọc được (${reasons.join("; ")})`;
  }
  return undefined;
}

function unlockVi(english: string): string {
  const url = english.match(/: (https:\/\/\S+)$/)?.[1];
  const lead = "Đặt YOUTUBE_API_KEY (miễn phí) để đọc ngày chính xác";
  return url ? `${lead}: ${url}` : lead;
}

/** One limits line in Vietnamese. Unknown snapshot notes stay as stored so two notes stay two lines. */
export function limitLineVi(line: string): string {
  if (line === "No long-form videos were found.") return "Không thấy video dài.";
  if (line === FEED_UNREAD) return "Nguồn feed công khai của YouTube không trả lời, nên các video mới nhất chưa có ngày chính xác cho đến khi đọc trang của video.";
  if (line === "The upload history could not be read." || line === "The upload history could not be read") return "Không đọc được lịch sử đăng.";
  if (line === "Livestreams and premieres are not told apart. One that is long-form and dated is counted as an upload.")
    return "Livestream và premiere không được tách riêng. Video dài có ngày đăng vẫn được tính là một lần đăng.";
  if (line === "Views read without an API key are rounded by YouTube, so ratios are approximate.")
    return "Lượt xem đọc khi không có API key bị YouTube làm tròn, nên tỷ lệ là gần đúng.";
  if (line === "Livestreams and premieres are not told apart from other videos, and a premiere's first days can move a usual level.")
    return "Livestream và premiere không được tách khỏi các video khác, và những ngày đầu của một premiere có thể làm mức thường ngày dịch.";
  if (line === "Not measured: no long-form videos.") return "Chưa đo được: không có video dài.";

  let match = line.match(/^(\d+) of (\d+) videos have no public view count\.$/);
  if (match) return `${match[1]} trên ${match[2]} video không có lượt xem công khai.`;

  match = line.match(/^Views relative to the usual level: left out (.+)\.$/);
  if (match) {
    const list = leftOutVi(match[1]!);
    if (list) return `Lượt xem so với mức thường ngày: để ngoài ${list}.`;
  }

  match = line.match(/^Not measured: the oldest long-form video has no exact date \((\d+) of (\d+) long-form videos have one\)\.$/);
  if (match) return `Chưa đo được: video dài cũ nhất không có ngày chính xác (${match[1]} trên ${match[2]} video dài có ngày).`;

  match = line.match(/^Not measured: no long-form video has an exact date\. (Set YOUTUBE_API_KEY \(free\) to read exact dates(?:: \S+)?)$/);
  if (match) return `Chưa đo được: không video dài nào có ngày chính xác. ${unlockVi(match[1]!)}`;

  match = line.match(/^Not measured: (\d+) videos? with an exact date, (\d+) needed\. (Set YOUTUBE_API_KEY \(free\) to read exact dates(?:: \S+)?)$/);
  if (match) return `Chưa đo được: ${match[1]} video có ngày chính xác, cần ${match[2]}. ${unlockVi(match[3]!)}`;

  match = line.match(/^The upload history could not be read \((.+)\) Only the newest videos from the public feed were checked\.$/);
  if (match) return `Không đọc được lịch sử đăng (${reasonVi(match[1]!)}). Chỉ kiểm tra các video mới nhất từ nguồn công khai.`;

  match = line.match(/^Upload history: only the newest (\d+) uploads were read \(the limit for one read\); older uploads are left out\.$/);
  if (match) return `Lịch sử đăng: chỉ đọc ${match[1]} video mới nhất (giới hạn của một lần đọc); các video cũ hơn bị để ngoài.`;

  match = line.match(/^The upload history could not be read in full \((.+)\) Only the newest (\d+) uploads were listed\.$/);
  if (match) return `Không đọc được hết lịch sử đăng (${reasonVi(match[1]!)}). Chỉ liệt kê ${match[2]} video mới nhất.`;

  match = line.match(/^YouTube stopped answering after (\d+) of (\d+) sampled videos \((.+)\) Nothing was retried\. The checks ran on what had been read; run again later for the rest\.$/);
  if (match) return `YouTube ngừng trả lời sau ${match[1]} trên ${match[2]} video đã lấy mẫu (${reasonVi(match[3]!)}). Không thử lại. Các bước kiểm tra chạy trên phần đã đọc; chạy lại sau để đọc phần còn lại.`;

  match = line.match(/^YouTube stopped answering after (\d+) of (\d+) measured videos \((.+)\) Nothing was retried\. The checks ran on what had been read; run again later for the rest\.$/);
  if (match) return `YouTube ngừng trả lời sau ${match[1]} trên ${match[2]} video đã đo (${reasonVi(match[3]!)}). Không thử lại. Các bước kiểm tra chạy trên phần đã đọc; chạy lại sau để đọc phần còn lại.`;

  match = line.match(/^Upload history: (\d+) new videos? read, the rest from this machine's cache \(read (.+)\)\. Run with --no-cache to read it again\.$/);
  if (match) return `Lịch sử đăng: đọc ${match[1]} video mới, phần còn lại lấy từ bộ nhớ đệm trên máy này (đọc ${cacheAgeVi(match[2]!)}). Chạy lại với --no-cache để đọc lại.`;

  match = line.match(/^Preview frames of (\d+) videos? came from this machine's cache; run with --no-cache to read them again\.$/);
  if (match) return `Khung xem trước của ${match[1]} video lấy từ bộ nhớ đệm trên máy này; chạy lại với --no-cache để đọc lại.`;

  match = line.match(/^Comments of (\d+) videos? came from this machine's cache \(read within the last (\d+) days\); run with --no-cache to read them again\.$/);
  if (match) return `Bình luận của ${match[1]} video lấy từ bộ nhớ đệm trên máy này (đọc trong ${match[2]} ngày gần nhất); chạy lại với --no-cache để đọc lại.`;

  match = line.match(/^Comments of (\d+) videos? came from this machine's cache \(read within the last (\d+) days\)\.$/);
  if (match) return `Bình luận của ${match[1]} video lấy từ bộ nhớ đệm trên máy này (đọc trong ${match[2]} ngày gần nhất).`;

  match = line.match(/^Transcripts for (\d+) videos spread over the channel's history: (.+?)\.( Bring those as files with --transcripts, or run again with --show-browser\.)?$/);
  if (match) {
    const parts = match[2]!.split(", ").map(transcriptPartVi);
    if (parts.every((part) => part !== undefined)) {
      const tail = match[3] ? " Đưa các bản chép lời đó bằng file với --transcripts, hoặc chạy lại với --show-browser." : "";
      return `Bản chép lời của ${match[1]} video trải trên lịch sử kênh: ${parts.join(", ")}.${tail}`;
    }
  }

  return line;
}

/** Vietnamese Giới hạn lines, in the same order, with a repeated sentence kept once. */
export function limitsVi(t: ChannelTeardown): string[] {
  const out: string[] = [];
  for (const line of t.limits) {
    const vi = limitLineVi(line);
    if (!out.includes(vi)) out.push(vi);
  }
  return out;
}
