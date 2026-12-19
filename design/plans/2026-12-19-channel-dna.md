# Plan: Channel DNA summary card

Spec: `design/specs/2026-12-19-channel-dna.md`

1. Compute the slots from an existing teardown, and stay quiet when a slot is missing. Fixture: a fictional 24-video channel with a repeated title, and a fictional 3-video channel. Test: `test/channel-dna.test.ts`. Files: `src/signals/channel-dna.ts`, `src/teardown.ts`.
2. Print the card in Markdown, HTML English and Vietnamese, the chat summary, and the extension surface. Same test file. Files: `src/teardown.ts`, `src/report/html.ts`, `src/report/chat.ts`.
3. Encode share URLs, and keep copy and download on the card. Same test file. Files: `src/signals/channel-dna.ts`, `src/report/html.ts`, `extension/panel.html`.
4. Update the older no-script assertions, `explain`, README, ROADMAP, PRD, and the Vietnamese README.
