/**
 * The only place the panel, options page and cache touch the extension APIs.
 * Chrome opens a side panel. There is no Firefox build in this version.
 */

export interface StorageArea {
  get(keys?: string | string[] | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  clear(): Promise<void>;
}

export interface ExtensionApi {
  sidePanel?: {
    setPanelBehavior(behavior: { openPanelOnActionClick: boolean }): Promise<void>;
  };
  action: {
    onClicked: {
      addListener(cb: () => void): void;
    };
  };
  storage: {
    local: StorageArea;
  };
  runtime: {
    id: string;
    getURL(path: string): string;
    openOptionsPage(): Promise<void> | void;
    onMessage: {
      addListener(cb: (message: unknown, sender: { id?: string }, sendResponse: (answer: unknown) => void) => boolean | void): void;
    };
  };
  tabs: {
    query(query: { active?: boolean; currentWindow?: boolean; url?: string }): Promise<Array<{ id?: number; url?: string; active?: boolean }>>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
    create(props: { url: string; active: boolean }): Promise<{ id?: number }>;
    update(tabId: number, props: { muted: boolean }): Promise<unknown>;
    get(tabId: number): Promise<{ status?: string; url?: string }>;
    remove(tabId: number): Promise<void>;
    onActivated?: { addListener(cb: () => void): void };
    onUpdated?: {
      addListener(cb: (tabId: number, change: { url?: string; status?: string }, tab: { active?: boolean }) => void): void;
    };
  };
}

type Scope = { chrome?: ExtensionApi };

export function extensionApi(scope: Scope = globalThis as Scope): ExtensionApi {
  if (scope.chrome) return scope.chrome;
  throw new Error("Extension APIs are not available");
}

/** The toolbar button opens the side panel. It does not start a run. */
export async function installPanelOpener(api: ExtensionApi): Promise<void> {
  if (!api.sidePanel) throw new Error("This browser has no side panel");
  await api.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
}

export function openOptionsPage(api: ExtensionApi): Promise<void> {
  return Promise.resolve(api.runtime.openOptionsPage());
}

export async function activeTabUrl(api: ExtensionApi): Promise<string | undefined> {
  const tabs = await api.tabs.query({ active: true, currentWindow: true });
  return tabs[0]?.url;
}

export function onActiveTabChange(refresh: () => void, api: ExtensionApi): void {
  api.tabs.onActivated?.addListener(() => refresh());
  api.tabs.onUpdated?.addListener((_tabId, change, tab) => {
    if (!tab.active) return;
    if (change.url !== undefined || change.status === "complete") refresh();
  });
}
