/**
 * The `video` teardown's Markdown in Vietnamese, line by line. The numbers are the engine's; only the words change.
 * A line this file does not know is kept as it is, so a new English line is never dropped.
 */

const SECTION: Record<string, string> = { hook: "Mở đầu", body: "Thân bài", ending: "Kết thúc" };
const sectionVi = (name: string): string => SECTION[name.toLowerCase()] ?? name;

const median = (rest: string | undefined): string => {
  const m = rest ? /^ \(median ([\d.,]+)\)$/.exec(rest) : null;
  return m ? ` (trung vị ${m[1]})` : rest ?? "";
};

const HEADINGS: Record<string, string> = {
  "# Video teardown": "# Mổ xẻ video",
  "## Hook": "## Mở đầu",
  "## Structure": "## Cấu trúc",
  "## Pace": "## Nhịp nói",
  "## Against the channel": "## So với kênh",
  "## Not measured": "## Chưa đo",
  "## Visual style": "## Phong cách hình ảnh",
  "Footage type (judgment)": "Loại cảnh quay (nhận định)",
  "Framing (judgment)": "Khung hình (nhận định)",
  "What the text does (judgment)": "Chữ trên hình dùng để làm gì (nhận định)",
  "Estimated from word count.": "Ước tính từ số chữ.",
};

const NOT_MEASURED: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^Not measured: hook\. No timestamps and no duration, so the first 30 seconds cannot be placed\.$/, () => "Chưa đo: mở đầu. Không có mốc thời gian và độ dài, nên không xác định được 30 giây đầu."],
  [/^Not measured: the main question's second\. No beat was named main question\.$/, () => "Chưa đo: giây nêu câu hỏi chính. Chưa có đoạn nào được đặt tên là câu hỏi chính."],
  [/^Not measured: the main question's second\. The main question has no read time\.$/, () => "Chưa đo: giây nêu câu hỏi chính. Câu hỏi chính chưa có thời điểm."],
  [/^Not measured: structure\. No beat was named\.$/, () => "Chưa đo: cấu trúc. Chưa có đoạn nào được đặt tên."],
  [/^Not measured: pace per section\. No section was named\.$/, () => "Chưa đo: nhịp từng phần. Chưa có phần nào được đặt tên."],
  [/^Not measured: comparison with the channel\. No channel id\.$/, () => "Chưa đo: so với kênh. Không có mã kênh."],
  [/^Not measured: comparison with the channel\. Fewer than 5 other videos of this channel have analysis results\.$/, () => "Chưa đo: so với kênh. Chưa đủ 5 video khác của kênh này đã được phân tích."],
  [/^Not measured: quotes\. No video id\.$/, () => "Chưa đo: trích dẫn. Không có mã video."],
  [/^Not measured: late turn\. No share is defined\.$/, () => "Chưa đo: đoạn chuyển muộn. Chưa xác định tỷ lệ."],
  [/^Not measured: pace for (.+)\. The section has no words\.$/, (m) => `Chưa đo: nhịp của ${sectionVi(m[1]!)}. Phần này không có chữ.`],
  [/^Not measured: words per minute for (.+)\. The section has no measured length in seconds\.$/, (m) => `Chưa đo: số chữ mỗi phút của ${sectionVi(m[1]!)}. Phần này chưa có độ dài tính bằng giây.`],
  [/^Not measured: visual style\. This video has no storyboard\.$/, () => "Chưa đo: phong cách hình ảnh. Video này không có ảnh xem trước."],
  [/^Not measured: visual style\. YouTube asked to confirm the reader is not a bot\.$/, () => "Chưa đo: phong cách hình ảnh. YouTube yêu cầu xác nhận không phải máy."],
  [/^Not measured: visual style\. YouTube asked to confirm the viewer's age\.$/, () => "Chưa đo: phong cách hình ảnh. YouTube yêu cầu xác nhận tuổi."],
  [/^Not measured: visual style\. YouTube asked for a sign-in before it served the storyboard\.$/, () => "Chưa đo: phong cách hình ảnh. YouTube yêu cầu đăng nhập trước khi cho xem ảnh xem trước."],
  [/^Not measured: visual style\. The storyboard listing could not be read\.$/, () => "Chưa đo: phong cách hình ảnh. Không đọc được danh sách ảnh xem trước."],
  [/^Not measured: visual style\. The preview images could not be read\.$/, () => "Chưa đo: phong cách hình ảnh. Không đọc được ảnh xem trước."],
  [/^Not measured: visual style\. The preview frames are more than (\d+) seconds apart\.$/, (m) => `Chưa đo: phong cách hình ảnh. Các khung xem trước cách nhau hơn ${m[1]} giây.`],
  [/^Not measured: visual style\. YouTube stopped answering\.$/, () => "Chưa đo: phong cách hình ảnh. YouTube ngừng trả lời."],
  [/^Not measured: footage type\. No frames were labelled\.$/, () => "Chưa đo: loại cảnh quay. Chưa khung hình nào được gắn nhãn."],
  [/^Not measured: framing\. No frames were labelled\.$/, () => "Chưa đo: khung hình. Chưa khung hình nào được gắn nhãn."],
  [/^Not measured: what the text does\. No frames were labelled\.$/, () => "Chưa đo: vai trò của chữ trên hình. Chưa khung hình nào được gắn nhãn."],
  [/^Not measured: editing pace for (.+)\. The section has fewer than two frames\.$/, (m) => `Chưa đo: nhịp cắt cảnh của ${sectionVi(m[1]!)}. Phần này có ít hơn hai khung hình.`],
  [/^Not measured: editing pace for (.+)\. The section has no read time\.$/, (m) => `Chưa đo: nhịp cắt cảnh của ${sectionVi(m[1]!)}. Phần này chưa có thời điểm.`],
  [/^Not measured: colour and brightness for (.+)\. No frame measurement\.$/, (m) => `Chưa đo: màu và độ sáng của ${sectionVi(m[1]!)}. Chưa có số đo khung hình.`],
  [/^Not measured: large text for (.+)\. No frame measurement\.$/, (m) => `Chưa đo: chữ lớn của ${sectionVi(m[1]!)}. Chưa có số đo khung hình.`],
];

const HUE: Record<string, string> = { dark: "tối", "light grey": "xám nhạt" };

function lineVi(line: string): string {
  const indent = /^\s*/.exec(line)![0];
  const body = line.slice(indent.length);
  if (HEADINGS[body]) return indent + HEADINGS[body]!;
  let m: RegExpExecArray | null;
  if ((m = /^### (.+)$/.exec(body))) return `${indent}### ${sectionVi(m[1]!)}`;
  if ((m = /^Video ([\w-]{11})$/.exec(body))) return `${indent}Video ${m[1]}`;
  if ((m = /^Words: (\d+)( \(median [\d.,]+\))?$/.exec(body))) return `${indent}Số chữ: ${m[1]}${median(m[2])}`;
  if ((m = /^Questions: (\d+)( \(median [\d.,]+\))?$/.exec(body))) return `${indent}Câu hỏi: ${m[1]}${median(m[2])}`;
  if ((m = /^You\/your: (\d+)( \(median [\d.,]+\))?$/.exec(body))) return `${indent}Gọi thẳng người xem (you/your): ${m[1]}${median(m[2])}`;
  if ((m = /^Numbers: (\d+)( \(median [\d.,]+\))?$/.exec(body))) return `${indent}Con số: ${m[1]}${median(m[2])}`;
  if ((m = /^Main question's second: ([\d.]+)( \(median [\d.,]+\))?$/.exec(body))) return `${indent}Giây nêu câu hỏi chính: ${m[1]}${median(m[2])}`;
  if ((m = /^([\w-]{11}) at (\d+:\d{2}(?::\d{2})?)$/.exec(body))) return `${indent}${m[1]} lúc ${m[2]}`;
  if ((m = /^Opening technique \(judgment\): (.+)$/.exec(body))) return `${indent}Cách mở đầu (nhận định): ${m[1]}`;
  if ((m = /^([\d.]+) picture changes per minute, estimated from preview frames, a lower bound( \(median [\d.,]+\))?$/.exec(body)))
    return `${indent}${m[1]} lần đổi hình mỗi phút, ước tính từ khung xem trước, mức tối thiểu${median(m[2])}`;
  if ((m = /^(\d+) of (\d+) frames with large text \(estimated\), measured( \(median [\d.,]+\))?$/.exec(body)))
    return `${indent}Chữ lớn ở ${m[1]} trên ${m[2]} khung hình (ước tính), đã đo${median(m[3])}`;
  if ((m = /^Near-black frames: (\d+) of (\d+)( \(median [\d.,]+\))?$/.exec(body))) return `${indent}Khung gần đen: ${m[1]} trên ${m[2]}${median(m[3])}`;
  if ((m = /^Dominant colours: (.+)$/.exec(body))) return `${indent}Màu chủ đạo: ${m[1]!.split(", ").map((hue) => HUE[hue] ?? hue).join(", ")}`;
  if (/^(brightness|contrast) /.test(body) && body.endsWith(", measured")) {
    return indent + body
      .replace(/^brightness /, "độ sáng ")
      .replace(/, contrast /, ", độ tương phản ")
      .replace(/^contrast /, "độ tương phản ")
      .replace(/ \(median ([\d.,]+)\)/g, " (trung vị $1)")
      .replace(/, measured$/, ", đã đo");
  }
  if ((m = /^- (.+?): (\d+) words(.*)$/.exec(body)) && !/share|start|length/.test(m[1]!)) {
    const rest = m[3]!
      .replace(/, ([\d.]+) words per minute/, ", $1 chữ mỗi phút")
      .replace(/, ([\d.]+) questions per 1,000 words/, ", $1 câu hỏi mỗi 1.000 chữ")
      .replace(/, ([\d.]+) you\/your per 1,000 words/, ", $1 lần gọi người xem mỗi 1.000 chữ");
    return `${indent}- ${sectionVi(m[1]!)}: ${m[2]} chữ${rest}`;
  }
  if ((m = /^- (.+)$/.exec(body)) && /, (share|start|length) /.test(body)) {
    return indent + body
      .replace(/, share ([\d.]+)%/, ", chiếm $1%")
      .replace(/, start ([\d.]+)s/, ", bắt đầu ở giây $1")
      .replace(/, length ([\d.]+)s/, ", dài $1 giây")
      .replace(/, length (\d+) words/, ", dài $1 chữ")
      .replace(/, estimated from word count/, ", ước tính từ số chữ");
  }
  for (const [pattern, say] of NOT_MEASURED) {
    const hit = pattern.exec(body);
    if (hit) return indent + say(hit);
  }
  return line;
}

export function videoMarkdownVi(markdown: string): string {
  return markdown.split("\n").map(lineVi).join("\n");
}
