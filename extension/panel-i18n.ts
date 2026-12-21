/**
 * The panel's own sentences in English and Vietnamese. The report keeps its own two languages.
 * The panel follows a saved choice, then the browser language, then English.
 */
export type PanelLang = "en" | "vi";

export const PANEL_LANG_KEY = "panelLang";

const EN = {
  lede: "See what works on any channel: rhythm, titles, top videos.",
  channelLabel: "Channel",
  channelPlaceholder: "@handle or channel link",
  filled: "Filled in from the open tab",
  run: "Break down this channel",
  aboutMinute: "About a minute. You can keep browsing.",
  note: "A background tab may use your YouTube session.",
  why: "Why?",
  whyText: "If you are signed in to YouTube, a background tab uses your YouTube session and may add the videos to your watch history.",
  stepChannel: "Channel",
  stepHistory: "Upload history",
  stepCaptions: "Captions",
  stepFrames: "Preview frames",
  minuteLeft: "About 1 minute left. You can keep browsing.",
  newRun: "New breakdown",
  tryAgain: "Try again",
  showDetails: "Show details",
  hideDetails: "Hide details",
  cancel: "Cancel",
  partial: "Only the 15 newest videos could be read. YouTube didn't return the full list.",
  addKey: "Add a free API key",
  open: "See full report",
  download: "Download",
  clearAsk: "Clear the saved report and cached reads on this machine?",
  clear: "Clear data",
  readingChannel: "Reading the channel",
  readingHistory: "Reading upload history",
  readingVideos: "Reading video pages",
  readingCaptions: "Reading captions",
  readingFrames: "Reading preview frames",
  of: "of",
  cleared: "Cleared on this machine.",
  cancelled: "Cancelled.",
  needChannel: "Type a channel, or open a channel or video page.",
  verification: "YouTube asked for a quick verification. Open YouTube in a tab and try again.",
  connection: "YouTube didn't answer. Check your connection and try again.",
  recent: "Recent",
  removeRecent: "Remove",
  compareOpen: "Compare with another channel",
  comparePlaceholder: "@other, @another (up to 4)",
  compareRun: "Compare",
  compareNeed: "Type one to four more channels to compare.",
  comparing: "Reading the channels, one at a time",
  videoRun: "Break down this video",
  readingVideo: "Reading the video",
  readingMine: "Also reading your channel",
};

export type PanelKey = keyof typeof EN;

const VI: Record<PanelKey, string> = {
  lede: "Xem điều gì đang hiệu quả ở một kênh: nhịp đăng, tiêu đề, video nổi bật.",
  channelLabel: "Kênh",
  channelPlaceholder: "@handle hoặc link kênh",
  filled: "Đã điền từ tab đang mở",
  run: "Phân tích kênh này",
  aboutMinute: "Khoảng một phút. Bạn có thể tiếp tục duyệt web.",
  note: "Một tab chạy nền có thể dùng phiên YouTube của bạn.",
  why: "Vì sao?",
  whyText: "Nếu bạn đang đăng nhập YouTube, tab chạy nền dùng phiên YouTube của bạn và có thể thêm các video vào lịch sử xem.",
  stepChannel: "Kênh",
  stepHistory: "Lịch sử tải lên",
  stepCaptions: "Phụ đề",
  stepFrames: "Khung hình xem trước",
  minuteLeft: "Còn khoảng 1 phút. Bạn có thể tiếp tục duyệt web.",
  newRun: "Phân tích kênh khác",
  tryAgain: "Thử lại",
  showDetails: "Xem chi tiết",
  hideDetails: "Ẩn chi tiết",
  cancel: "Hủy",
  partial: "Chỉ đọc được 15 video mới nhất. YouTube không trả về đủ danh sách.",
  addKey: "Thêm API key miễn phí",
  open: "Xem báo cáo đầy đủ",
  download: "Tải về",
  clearAsk: "Xóa báo cáo đã lưu và dữ liệu đã đọc trên máy này?",
  clear: "Xóa dữ liệu",
  readingChannel: "Đang đọc kênh",
  readingHistory: "Đang đọc lịch sử tải lên",
  readingVideos: "Đang đọc trang video",
  readingCaptions: "Đang đọc phụ đề",
  readingFrames: "Đang đọc khung hình xem trước",
  of: "trên",
  cleared: "Đã xóa trên máy này.",
  cancelled: "Đã hủy.",
  needChannel: "Nhập một kênh, hoặc mở trang kênh hay trang video.",
  verification: "YouTube yêu cầu xác minh nhanh. Hãy mở YouTube trong một tab rồi thử lại.",
  connection: "YouTube không phản hồi. Hãy kiểm tra kết nối rồi thử lại.",
  recent: "Gần đây",
  removeRecent: "Xóa",
  compareOpen: "So sánh với kênh khác",
  comparePlaceholder: "@kenh-khac, @kenh-nua (tối đa 4)",
  compareRun: "So sánh",
  compareNeed: "Nhập thêm 1 đến 4 kênh để so sánh.",
  comparing: "Đang đọc từng kênh một",
  videoRun: "Phân tích video này",
  readingVideo: "Đang đọc video",
  readingMine: "Đọc thêm kênh của bạn",
};

export const PANEL_TEXT: Record<PanelLang, Record<PanelKey, string>> = { en: EN, vi: VI };

/** "✓ Compared 3 channels" in the panel language. */
export function compareSummary(lang: PanelLang, count: number): string {
  return lang === "vi" ? `✓ Đã so sánh ${count} kênh` : `✓ Compared ${count} channels`;
}

/** "✓ Video teardown · <id>" in the panel language. */
export function videoSummary(lang: PanelLang, id: string): string {
  return lang === "vi" ? `✓ Phân tích video · ${id}` : `✓ Video teardown · ${id}`;
}

export function panelText(lang: PanelLang, key: PanelKey): string {
  return PANEL_TEXT[lang][key];
}

/** A saved "en" or "vi" wins; otherwise a browser language starting with "vi"; otherwise English. */
export function pickPanelLang(saved: unknown, browserLang: string | undefined): PanelLang {
  if (saved === "en" || saved === "vi") return saved;
  return browserLang?.toLowerCase().startsWith("vi") ? "vi" : "en";
}

/** Write every element marked data-i18n, and the input's placeholder, in that language. */
export function applyPanelText(doc: Document, lang: PanelLang): void {
  for (const node of Array.from(doc.querySelectorAll?.<HTMLElement>("[data-i18n]") ?? [])) {
    const key = node.dataset.i18n as PanelKey | undefined;
    if (key && key in EN) node.textContent = PANEL_TEXT[lang][key];
  }
  const input = doc.querySelector?.<HTMLInputElement>("#channel");
  if (input) input.placeholder = PANEL_TEXT[lang].channelPlaceholder;
  const other = doc.querySelector?.<HTMLInputElement>("#compare-with");
  if (other) other.placeholder = PANEL_TEXT[lang].comparePlaceholder;
  // The details button's words follow its state, so it has no data-i18n key of its own.
  const details = doc.querySelector?.<HTMLElement>("#details");
  if (details) details.textContent = PANEL_TEXT[lang][details.getAttribute("aria-expanded") === "true" ? "hideDetails" : "showDetails"];
  if (doc.documentElement) doc.documentElement.lang = lang;
}
