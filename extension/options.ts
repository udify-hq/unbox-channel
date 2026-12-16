/**
 * Optional YouTube Data API key. It is stored on this machine and sent only to www.googleapis.com.
 */
import { API_KEY_STORAGE_KEY, normalizeApiKey, readApiKey } from "./api-key.ts";
import { extensionApi } from "./browser.ts";

export function bootOptions(doc: Document, api = extensionApi()): void {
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
