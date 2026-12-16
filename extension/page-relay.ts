/**
 * Content script on https://www.youtube.com/* only.
 * Relays the two continuation POSTs, and on a watch page reads the transcript panel.
 * It sends no cookies and sets no header but content-type.
 */
import { answerRelay } from "./page-relay-core.ts";
import { answerTranscript, pressShowTranscript, readPanelRows, TRANSCRIPT_TYPE, type PageDeps } from "./transcript-page-core.ts";

type MessageApi = {
  runtime: {
    id: string;
    onMessage: {
      addListener(cb: (message: unknown, sender: { id?: string }, sendResponse: (answer: unknown) => void) => boolean | void): void;
    };
  };
};

const scope = globalThis as unknown as { chrome?: MessageApi };
const api = scope.chrome;

const page: PageDeps = {
  href: () => location.href,
  ready: () => !!document.querySelector("#movie_player, ytd-player") && !!document.querySelector("ytd-watch-metadata, #description, ytd-text-inline-expander"),
  pauseVideos: () => {
    document.querySelectorAll("video").forEach((video) => video.pause());
  },
  press: (waitMs) => pressShowTranscript(document, waitMs, Date.now, (ms) => new Promise((resolve) => setTimeout(resolve, ms))),
  rows: () => readPanelRows(document),
  gate: () => document.querySelector("ytd-player-error-message-renderer, yt-playability-error-supported-renderers, #player .ytp-error")?.textContent ?? undefined,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
};

const typeOf = (message: unknown): unknown => (message && typeof message === "object" ? (message as { type?: unknown }).type : undefined);

api?.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const runtimeId = api.runtime.id;
  const type = typeOf(message);
  const answer = type === TRANSCRIPT_TYPE ? answerTranscript(message, sender, runtimeId, page) : answerRelay(message, sender, runtimeId, fetch.bind(globalThis));
  void answer.then(
    (value) => sendResponse(value),
    () => sendResponse(undefined),
  );
  return true;
});
