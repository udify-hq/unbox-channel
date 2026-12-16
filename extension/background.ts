/**
 * The toolbar button opens the side panel. This worker does not start a run.
 */
import { extensionApi, installPanelOpener } from "./browser.ts";

installPanelOpener(extensionApi()).catch((err: unknown) => {
  console.error("Failed to set the toolbar button:", err);
});
