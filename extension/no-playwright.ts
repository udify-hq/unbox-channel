/**
 * Stands in for playwright-core in the extension bundle.
 * The CLI's hidden Chrome reader loads that library. The extension reads transcripts
 * in a background tab and never calls that reader. If the bundle ever did, this import fails.
 */
throw new Error("the browser automation library is not part of the extension");
export {};
