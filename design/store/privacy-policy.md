# Privacy Policy for Unbox Channel

Last updated: 17 December 2026

Unbox Channel is a Chrome extension that breaks down one public YouTube channel and shows the report in a side panel. This policy explains what it reads, what it stores, and how that data is handled.

## What the extension reads

Only after you click **Break down**, the extension reads public YouTube pages from your browser for the one channel you chose: the channel page when needed, the public feed, the uploads list, watch pages, the first comment page of measured videos, public thumbnails and preview frames (from i.ytimg.com), and transcripts. Transcripts are read by opening each selected video in a muted, paused background tab and reading the page's "Show transcript" panel, then closing the tab.

When the side panel opens, it reads the address of the active tab. If that tab is a YouTube channel or video page, the panel fills in that channel. It keeps no browsing history.

If you save an optional YouTube Data API key on the options page, the extension sends that key only to www.googleapis.com. With no key saved, www.googleapis.com is not contacted.

The extension's own requests send no cookies. It never reads cookies or account data. If you are signed in to YouTube, a background transcript tab uses your YouTube session, as when you open the video yourself, and may add that video to your watch history.

## Where the work happens

Everything is computed on your machine. The extension has no server of its own. There is no account and no telemetry. Nothing you read or compute is uploaded to the publisher.

## What is stored, and where

The extension keeps data only in the browser's local storage on your machine:

- A cache of public data it has read: the public uploads list, transcripts, preview frames and thumbnails (kept for up to 7 days), and public comments (kept for up to 3 days).
- The last saved report, so the panel can show it again.
- The optional YouTube Data API key, if you saved one.

## Clear data

**Clear data** in the side panel empties the extension's local storage: the cache, the optional key and the saved report. Removing the extension also removes its local storage.

## Sharing

The extension does not sell, rent or transfer your data to anyone. It does not use data for advertising, credit decisions or any purpose other than producing the report you asked for. The .md and .json downloads are saved by your browser to your machine only when you click them.

## Changes

If this policy changes, the updated version will be posted at this address with a new date.

## Contact

Questions about this policy: open an issue at https://github.com/udify-hq/unbox-channel/issues
