import { sentences, words } from "../text.ts";

/**
 * Verbatim evidence quotes for one video (principle 8).
 * Spec: design/specs/2026-12-16-evidence-quotes.md.
 * The caller marks the hook and the section. The quote is the transcript sentence that contains that line.
 * A sentence that is the whole transcript is not quoted. There is no numeric cap.
 * No network, no clock, no model, no cache. The same input returns the same quotes.
 */

export interface QuoteSection {
  name: string;
  text: string;
}

export interface QuoteCandidate {
  role: "hook" | "section-opener";
  text: string;
  startSeconds: number | null;
  /** Section name for a section opener. The hook has none. */
  section?: string;
}

export interface QuoteInput {
  videoId: string;
  /** The whole video's transcript. */
  transcript: string;
  /** Named sections in video order. Each text is that section's own text. */
  sections: readonly QuoteSection[];
  candidates: readonly QuoteCandidate[];
}

export interface SelectedQuote {
  videoId: string;
  role: "hook" | "section-opener";
  /** Present on a section opener and absent on a hook. */
  section?: string;
  text: string;
  startSeconds: number;
}

type Picked = { role: "hook"; text: string; startSeconds: number } | { role: "section-opener"; section: string; text: string; startSeconds: number };

function openingLine(text: string): string | undefined {
  return sentences(text)[0];
}

/** The transcript sentence that contains the marked line. The line may be a fragment of that sentence. */
function containingSentence(transcript: string, line: string): string | undefined {
  return sentences(transcript).find((sentence) => sentence.includes(line));
}

function isWholeTranscript(transcript: string, sentence: string): boolean {
  const body = sentences(transcript);
  return body.length === 1 && body[0] === sentence;
}

function pick(candidate: QuoteCandidate, transcript: string, sections: readonly QuoteSection[]): Picked | undefined {
  const line = openingLine(candidate.text);
  if (line === undefined || words(line).length < 1) return undefined;
  const sentence = containingSentence(transcript, line);
  if (sentence === undefined || !transcript.includes(sentence)) return undefined;
  if (isWholeTranscript(transcript, sentence)) return undefined;
  if (typeof candidate.startSeconds !== "number" || !Number.isFinite(candidate.startSeconds)) return undefined;
  const startSeconds = candidate.startSeconds;

  switch (candidate.role) {
    case "hook":
      return { role: "hook", text: sentence, startSeconds };
    case "section-opener": {
      const name = candidate.section;
      if (name === undefined) return undefined;
      const matches = sections.filter((section) => section.name === name);
      if (matches.length !== 1) return undefined;
      const opener = openingLine(matches[0]!.text);
      if (opener === undefined || opener !== line || !sentence.includes(opener)) return undefined;
      return { role: "section-opener", section: name, text: sentence, startSeconds };
    }
    default: {
      const neverRole: never = candidate.role;
      throw new Error(`Unexpected quote role: ${String(neverRole)}`);
    }
  }
}

/** From the caller's marked spans, keep the transcript sentence that contains each one. */
export function selectQuotes(input: QuoteInput): SelectedQuote[] {
  if (words(input.transcript).length === 0) return [];
  const kept: SelectedQuote[] = [];
  for (const candidate of input.candidates) {
    const picked = pick(candidate, input.transcript, input.sections);
    if (picked === undefined) continue;
    if (kept.some((quote) => quote.text === picked.text && quote.startSeconds === picked.startSeconds)) continue;
    kept.push({ videoId: input.videoId, ...picked });
  }
  return kept;
}
