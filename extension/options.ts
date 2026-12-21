/**
 * Optional YouTube Data API key. It is stored on this machine and sent only to www.googleapis.com.
 */
import { API_KEY_STORAGE_KEY, MY_CHANNEL_KEY, normalizeApiKey, readApiKey, readMyChannel } from "./api-key.ts";
import { extensionApi } from "./browser.ts";
import { panelChannelRefs, PASTE_CHANNEL_HINT } from "./channel-ref.ts";
import { PANEL_LANG_KEY, pickPanelLang, type PanelLang } from "./panel-i18n.ts";

const MINE_TEXT: Record<PanelLang, { label: string; placeholder: string; save: string; hint: string; saved: string; cleared: string; one: string }> = {
  en: {
    label: "My channel (optional)",
    placeholder: "@yourhandle or channel link",
    save: "Save",
    hint: "When set, each breakdown also reads your channel and shows it next to the channel you break down, under Your channel. Leave it empty to skip that read.",
    saved: "Saved on this machine. The next breakdown also reads this channel.",
    cleared: "Cleared. A breakdown reads only the channel you name.",
    one: PASTE_CHANNEL_HINT,
  },
  vi: {
    label: "Kênh của tôi (không bắt buộc)",
    placeholder: "@handle của bạn hoặc link kênh",
    save: "Lưu",
    hint: "Khi có kênh ở đây, mỗi lần phân tích sẽ đọc thêm kênh của bạn và đặt cạnh kênh đang phân tích, ở phần Kênh của bạn. Để trống nếu không cần.",
    saved: "Đã lưu trên máy này. Lần phân tích tới sẽ đọc thêm kênh này.",
    cleared: "Đã xóa. Phân tích chỉ đọc kênh bạn nhập.",
    one: "Dán link kênh YouTube hoặc @handle, ví dụ @TenKenh hoặc youtube.com/@TenKenh.",
  },
};

/** One channel ref, or undefined when the field holds a spaced name or more than one channel. */
export function myChannelValue(raw: string): { value?: string; error?: boolean } {
  const text = raw.trim();
  if (text === "") return {};
  const refs = panelChannelRefs(text);
  if (refs.length !== 1 || /\s/.test(refs[0]!)) return { error: true };
  return { value: refs[0]! };
}

function bootMine(doc: Document, api: ReturnType<typeof extensionApi>, lang: PanelLang): void {
  const text = MINE_TEXT[lang];
  const input = doc.querySelector<HTMLInputElement>("#my-channel");
  const saved = doc.querySelector("#mine-saved");
  const label = doc.querySelector("#mine-label");
  const save = doc.querySelector("#mine-save");
  const hint = doc.querySelector("#mine-hint");
  if (label) label.textContent = text.label;
  if (save) save.textContent = text.save;
  if (hint) hint.textContent = text.hint;
  if (input) input.placeholder = text.placeholder;
  void api.storage.local.get(MY_CHANNEL_KEY).then((all) => {
    const mine = readMyChannel(all);
    if (input && mine) input.value = mine;
  });
  doc.querySelector("#mine")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const parsed = myChannelValue(input?.value ?? "");
    if (parsed.error) {
      if (saved) saved.textContent = text.one;
      return;
    }
    void api.storage.local.set({ [MY_CHANNEL_KEY]: parsed.value ?? "" }).then(() => {
      if (saved) saved.textContent = parsed.value ? text.saved : text.cleared;
    });
  });
}

export function bootOptions(doc: Document, api = extensionApi(), browserLang: string | undefined = typeof navigator === "undefined" ? undefined : navigator.language): void {
  void api.storage.local.get(PANEL_LANG_KEY).then((all) => bootMine(doc, api, pickPanelLang(all[PANEL_LANG_KEY], browserLang)));
  const input = doc.querySelector<HTMLInputElement>("#api-key");
  const saved = doc.querySelector("#saved");
  void api.storage.local.get(API_KEY_STORAGE_KEY).then((all) => {
    const key = readApiKey(all);
    if (input && key) input.value = key;
  });
  doc.querySelector("#key")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const key = normalizeApiKey(input?.value ?? "");
    void api.storage.local.set({ [API_KEY_STORAGE_KEY]: key ?? "" }).then(() => {
      if (saved) saved.textContent = key ? "Saved on this machine." : "Cleared. Public pages will be read.";
    });
  });
}

if (typeof document !== "undefined") bootOptions(document);
