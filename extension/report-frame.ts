/** Script of report.html. It replaces the page with the report the panel sends. */
import { startReportPage } from "./report-frame-core.ts";

startReportPage({
  host: window.parent !== window ? window.parent : (window.opener as Window | null),
  listen: (cb) => window.addEventListener("message", cb),
  write: (html) => {
    document.open();
    document.write(html);
    document.close();
  },
});
