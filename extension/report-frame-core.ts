/**
 * The report runs in report.html, a sandbox page declared in the manifest.
 * Chrome lets a sandbox page run the report's inline script; an ordinary extension page may not,
 * and a Manifest V3 extension cannot add a script hash to its extension_pages CSP.
 * The panel sends the report HTML to that page once the page says it is ready.
 */
export const REPORT_PAGE = "report.html";
export const REPORT_READY = "unbox-report-ready";
export const REPORT_HTML = "unbox-report-html";

export interface ReportPageDeps {
  /** The panel: the frame's parent, or the opener of a full-report tab. */
  host: { postMessage(message: unknown, targetOrigin: string): void } | null;
  listen(cb: (event: { source: unknown; data: unknown }) => void): void;
  write(html: string): void;
}

/** Ask the panel for the report and write it once. Messages from anyone but the panel are ignored. */
export function startReportPage(deps: ReportPageDeps): void {
  const host = deps.host;
  if (!host) return;
  let written = false;
  deps.listen((event) => {
    if (written || event.source !== host) return;
    const data = event.data as { type?: unknown; html?: unknown } | null;
    if (!data || data.type !== REPORT_HTML || typeof data.html !== "string") return;
    written = true;
    deps.write(data.html);
  });
  host.postMessage({ type: REPORT_READY }, "*");
}
