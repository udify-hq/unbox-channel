// Channels, videos and notes are invented. No real channel is named.
// Issue #184. English limits stay on the teardown and in Markdown. The Vietnamese HTML block
// prints a Vietnamese sentence for every Unbox limit line, and never repeats the missing-line placeholder.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { htmlWithLang } from "../extension/panel.ts";
import { UPLOAD_HISTORY_UNREAD } from "../src/ingest/upload-note.ts";
import { buildReport } from "../src/report/build.ts";
import { renderHtml } from "../src/report/html.ts";
import { README_API_KEY } from "../src/report/unlock.ts";
import { limitLineVi } from "../src/report/limits-vi.ts";
import { renderMarkdown, teardownChannel } from "../src/teardown.ts";
import type { ChannelSnapshot, Video } from "../src/types.ts";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const DAY = 86_400_000;
const PLACEHOLDER = "Chưa đo được phần này.";

const video = (i: number, over: Partial<Video> = {}): Video => ({
  id: `lim${String(i).padStart(8, "0")}`,
  title: `Fictional limit video ${i}`,
  durationSeconds: 600 + i,
  views: 1_000 * (i + 1),
  publishedAt: new Date(NOW - (40 + 7 * i) * DAY).toISOString(),
  ...over,
});

function snap(videos: Video[], over: Partial<ChannelSnapshot> = {}): ChannelSnapshot {
  return {
    channel: { id: "UCfictionalLimitNotesVi1", title: "Fictional Limit Bench" },
    source: "file",
    fetchedAt: new Date(NOW).toISOString(),
    videos,
    ...over,
  };
}

function viSlice(html: string): string {
  const at = html.indexOf('<div class="vi"');
  assert.ok(at >= 0);
  return html.slice(at).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function limitsVi(html: string): string[] {
  const vi = viSlice(html);
  const at = vi.indexOf("<h3>Giới hạn</h3>");
  assert.ok(at >= 0, "Vietnamese block has Giới hạn");
  const block = vi.slice(at, vi.indexOf("</ul>", at));
  return [...block.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]!);
}

function reportOf(snapshot: ChannelSnapshot, now: number | undefined = NOW) {
  const teardown = teardownChannel(snapshot, now === undefined ? {} : { now });
  const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown), lang: "vi" });
  return { teardown, html, markdown: renderMarkdown(teardown), lines: limitsVi(html) };
}

function assertTranslated(lines: string[], english: string, vietnamese: string) {
  assert.equal(lines.includes(PLACEHOLDER), false, lines.join("\n"));
  assert.equal(lines.includes(english), false, `English limit leaked: ${english}`);
  assert.ok(lines.includes(vietnamese), `missing Vietnamese for ${english}\n${lines.join("\n")}`);
}

test("Vietnamese Giới hạn translates every teardown limit, including the livestream upload note", () => {
  const dated = reportOf(snap(Array.from({ length: 30 }, (_, i) => video(i)), { source: "public-pages" }));
  assert.ok(dated.teardown.limits.includes("Livestreams and premieres are not told apart. One that is long-form and dated is counted as an upload."));
  assertTranslated(
    dated.lines,
    "Livestreams and premieres are not told apart. One that is long-form and dated is counted as an upload.",
    "Livestream và premiere không được tách riêng. Video dài có ngày đăng vẫn được tính là một lần đăng.",
  );
  assertTranslated(
    dated.lines,
    "Views read without an API key are rounded by YouTube, so ratios are approximate.",
    "Lượt xem đọc khi không có API key bị YouTube làm tròn, nên tỷ lệ là gần đúng.",
  );
  assertTranslated(
    dated.lines,
    "Livestreams and premieres are not told apart from other videos, and a premiere's first days can move a usual level.",
    "Livestream và premiere không được tách khỏi các video khác, và những ngày đầu của một premiere có thể làm mức thường ngày dịch.",
  );
  assert.equal(dated.lines.filter((line) => line === PLACEHOLDER).length, 0);
  assert.match(dated.markdown, /Livestreams and premieres are not told apart\. One that is long-form and dated is counted as an upload\./);
  assert.doesNotMatch(dated.markdown, /Livestream và premiere không được tách riêng/);
});

test("missing views, missing dates and an empty channel each get their own Vietnamese limit", () => {
  const missingViews = reportOf(snap([video(0), video(1, { views: undefined }), video(2)]));
  assertTranslated(missingViews.lines, "1 of 3 videos have no public view count.", "1 trên 3 video không có lượt xem công khai.");

  const missingDate = reportOf(snap([video(0), video(1), video(2, { publishedAt: undefined })]));
  const oldest = "Not measured: the oldest long-form video has no exact date (2 of 3 long-form videos have one).";
  assert.ok(missingDate.teardown.limits.includes(oldest));
  assertTranslated(missingDate.lines, oldest, "Chưa đo được: video dài cũ nhất không có ngày chính xác (2 trên 3 video dài có ngày).");

  const undated = reportOf(snap(Array.from({ length: 4 }, (_, i) => video(i, { publishedAt: undefined }))));
  const noneDated = "Not measured: the oldest long-form video has no exact date (0 of 4 long-form videos have one).";
  assert.ok(undated.teardown.limits.includes(noneDated), undated.teardown.limits.join("\n"));
  assertTranslated(undated.lines, noneDated, "Chưa đo được: video dài cũ nhất không có ngày chính xác (0 trên 4 video dài có ngày).");
  const cadenceNone = `Not measured: no long-form video has an exact date. Set YOUTUBE_API_KEY (free) to read exact dates: ${README_API_KEY}`;
  assert.equal(undated.teardown.cadence.notMeasured, cadenceNone);
  assert.equal(
    limitLineVi(cadenceNone),
    `Chưa đo được: không video dài nào có ngày chính xác. Đặt YOUTUBE_API_KEY (miễn phí) để đọc ngày chính xác: ${README_API_KEY}`,
  );

  const fewDated = reportOf(snap(Array.from({ length: 6 }, (_, i) => video(i, i < 3 ? { publishedAt: undefined } : {}))));
  const few = fewDated.teardown.limits.find((line) => /videos with an exact date/.test(line));
  assert.ok(few, fewDated.teardown.limits.join("\n"));
  const datedCount = fewDated.teardown.cadence.dated;
  assertTranslated(
    fewDated.lines,
    few,
    `Chưa đo được: ${datedCount} video có ngày chính xác, cần 10. Đặt YOUTUBE_API_KEY (miễn phí) để đọc ngày chính xác: ${README_API_KEY}`,
  );

  const empty = reportOf(snap([], { notes: ["The upload history could not be read."] }));
  assert.deepEqual(empty.teardown.limits, ["No long-form videos were found.", "The upload history could not be read."]);
  assertTranslated(empty.lines, "No long-form videos were found.", "Không thấy video dài.");
  assertTranslated(empty.lines, "The upload history could not be read.", "Không đọc được lịch sử đăng.");
  assert.equal(new Set(empty.lines).size, empty.lines.length);
});

test("usual-level exclusions stay one Vietnamese sentence, with each reason named", () => {
  const videos = Array.from({ length: 30 }, (_, i) =>
    video(i, {
      views: i === 4 ? undefined : 9_000,
      durationSeconds: i === 5 ? undefined : 600,
      publishedAt: i === 6 ? undefined : new Date(NOW - (i < 3 ? 2 : 40 + i) * DAY).toISOString(),
    }),
  );
  const opened = reportOf(snap(videos, { source: "public-pages" }));
  const english = opened.teardown.limits.find((line) => line.startsWith("Views relative to the usual level: left out "));
  assert.ok(english, opened.teardown.limits.join("\n"));
  const vietnamese = opened.lines.find((line) => line.startsWith("Lượt xem so với mức thường ngày: để ngoài "));
  assert.ok(vietnamese, opened.lines.join("\n"));
  assert.equal(opened.lines.includes(english), false);
  assert.equal(opened.lines.includes(PLACEHOLDER), false);
  assert.match(vietnamese, /chưa rõ thời lượng|lượt xem bị ẩn hoặc chưa rõ|chưa đủ 28 ngày hoặc chưa rõ tuổi|quá sát đầu hoặc cuối lịch sử kênh/);
});

test("YouTube stop, partial history and cache notes are Vietnamese, and two warnings stay two lines", () => {
  const notes = [
    `${UPLOAD_HISTORY_UNREAD} (YouTube answered HTTP 403.) Only the newest videos from the public feed were checked.`,
    "YouTube stopped answering after 2 of 6 sampled videos (YouTube answered HTTP 429.) Nothing was retried. The checks ran on what had been read; run again later for the rest.",
    "YouTube stopped answering after 1 of 4 measured videos (YouTube's answer could not be read.) Nothing was retried. The checks ran on what had been read; run again later for the rest.",
    "Upload history: 1 new video read, the rest from this machine's cache (read today). Run with --no-cache to read it again.",
    "Upload history: 3 new videos read, the rest from this machine's cache (read 1 day ago). Run with --no-cache to read it again.",
    "Preview frames of 1 video came from this machine's cache; run with --no-cache to read them again.",
    "Preview frames of 2 videos came from this machine's cache; run with --no-cache to read them again.",
    "Comments of 1 video came from this machine's cache (read within the last 3 days); run with --no-cache to read them again.",
    "Comments of 2 videos came from this machine's cache (read within the last 3 days).",
    "Transcripts for 3 videos spread over the channel's history: 1 from your files, 1 from public caption tracks, 1 could not be read (1: the page has no transcript button). Bring those as files with --transcripts, or run again with --show-browser.",    "Upload history: only the newest 2000 uploads were read (the limit for one read); older uploads are left out.",
  ];
  const opened = reportOf(snap(Array.from({ length: 8 }, (_, i) => video(i)), { notes, source: "public-pages" }));
  for (const note of notes) assert.ok(opened.teardown.limits.includes(note), note);

  const expected = [
    "Không đọc được lịch sử đăng (YouTube trả lời HTTP 403). Chỉ kiểm tra các video mới nhất từ nguồn công khai.",
    "YouTube ngừng trả lời sau 2 trên 6 video đã lấy mẫu (YouTube trả lời HTTP 429). Không thử lại. Các bước kiểm tra chạy trên phần đã đọc; chạy lại sau để đọc phần còn lại.",
    "YouTube ngừng trả lời sau 1 trên 4 video đã đo (Không đọc được câu trả lời của YouTube). Không thử lại. Các bước kiểm tra chạy trên phần đã đọc; chạy lại sau để đọc phần còn lại.",
    "Lịch sử đăng: đọc 1 video mới, phần còn lại lấy từ bộ nhớ đệm trên máy này (đọc hôm nay). Chạy lại với --no-cache để đọc lại.",
    "Lịch sử đăng: đọc 3 video mới, phần còn lại lấy từ bộ nhớ đệm trên máy này (đọc cách đây 1 ngày). Chạy lại với --no-cache để đọc lại.",
    "Khung xem trước của 1 video lấy từ bộ nhớ đệm trên máy này; chạy lại với --no-cache để đọc lại.",
    "Khung xem trước của 2 video lấy từ bộ nhớ đệm trên máy này; chạy lại với --no-cache để đọc lại.",
    "Bình luận của 1 video lấy từ bộ nhớ đệm trên máy này (đọc trong 3 ngày gần nhất); chạy lại với --no-cache để đọc lại.",
    "Bình luận của 2 video lấy từ bộ nhớ đệm trên máy này (đọc trong 3 ngày gần nhất).",
    "Bản chép lời của 3 video trải trên lịch sử kênh: 1 từ file của bạn, 1 từ phụ đề công khai, 1 không đọc được (1: trang không có nút bản chép lời). Đưa các bản chép lời đó bằng file với --transcripts, hoặc chạy lại với --show-browser.",
    "Lịch sử đăng: chỉ đọc 2000 video mới nhất (giới hạn của một lần đọc); các video cũ hơn bị để ngoài.",
  ];
  for (let i = 0; i < notes.length; i++) assertTranslated(opened.lines, notes[i]!, expected[i]!);
  assert.equal(opened.lines.includes(PLACEHOLDER), false);
  assert.equal(new Set(opened.lines).size, opened.lines.length, opened.lines.join("\n"));

  const vi = viSlice(htmlWithLang(opened.html, "vi"));
  assert.match(vi, /YouTube ngừng trả lời sau 2 trên 6 video đã lấy mẫu/);
  assert.doesNotMatch(viSlice(opened.html), /Chưa đo được phần này\./);
});

test("two different snapshot notes stay two different lines, and Markdown --lang vi stays English", () => {
  const notes = [
    "Every channel, video, title and number in this file is invented for the example.",
    "No video in this file has an upload date, as when the reader could not get exact dates.",
  ];
  const opened = reportOf(snap(Array.from({ length: 4 }, (_, i) => video(i, { publishedAt: undefined })), { notes }));
  assert.equal(opened.lines.includes(PLACEHOLDER), false, opened.lines.join("\n"));
  assert.equal(opened.lines.filter((line) => line === notes[0] || line === notes[1]).length, 2, opened.lines.join("\n"));
  assert.match(opened.markdown, /## Limits/);
  for (const note of notes) assert.match(opened.markdown, new RegExp(note.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(opened.markdown, /Không thấy video dài|Giới hạn/);
});

test("every limits.push and notes.push template in src has a Vietnamese HTML line", () => {
  const files = [
    "src/teardown.ts",
    ...readdirSync("src/ingest")
      .filter((name) => name.endsWith(".ts"))
      .map((name) => join("src/ingest", name)),
    ...readdirSync("src/signals")
      .filter((name) => name.endsWith(".ts"))
      .map((name) => join("src/signals", name)),
    "src/breakdown-run.ts",
  ];
  const templates: string[] = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/(?:limits|notes)\.push\((`[^`]+`|"[^"]+")\)/g)) templates.push(`${file}: ${match[1]}`);
    for (const match of text.matchAll(/notes: \[\.\.\.\(snapshot\.notes \?\? \[\]\), (`[^`]+`)\]/g)) templates.push(`${file}: ${match[1]}`);
  }
  assert.ok(templates.length >= 8, templates.join("\n"));
  const covered = [
    "No long-form videos were found.",
    "videos have no public view count.",
    "Livestreams and premieres are not told apart. One that is long-form and dated is counted as an upload.",
    "Views relative to the usual level: left out",
    "Views read without an API key are rounded by YouTube",
    "Livestreams and premieres are not told apart from other videos",
    "Upload history:",
    UPLOAD_HISTORY_UNREAD,
    "${UPLOAD_HISTORY_UNREAD}",
    "YouTube stopped answering after",
    "Preview frames of",
    "Comments of",
    "Transcripts for",
  ];
  for (const template of templates) {
    assert.ok(
      covered.some((piece) => template.includes(piece)),
      `no Vietnamese coverage listed for ${template}`,
    );
  }
});

test("example channels do not repeat the missing-line placeholder in Giới hạn", () => {
  for (const name of readdirSync("examples/channels").filter((file) => file.endsWith(".json"))) {
    const snapshot = JSON.parse(readFileSync(join("examples/channels", name), "utf8")) as ChannelSnapshot;
    const teardown = teardownChannel(snapshot);
    if (teardown.limits.length === 0) continue;
    const html = renderHtml(buildReport(teardown), { markdown: renderMarkdown(teardown), lang: "vi" });
    const lines = limitsVi(html);
    assert.equal(lines.includes(PLACEHOLDER), false, `${name}: ${lines.join(" | ")}`);
    const unbox = teardown.limits.filter((line) => !(snapshot.notes ?? []).includes(line));
    for (const line of unbox) assert.equal(lines.includes(line), false, `${name} leaked ${line}`);
  }
});
