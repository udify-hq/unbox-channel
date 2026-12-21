/**
 * Title forms and repeated title frames.
 * Spec: design/specs/2026-12-07-title-forms.md
 * PRD: R1 (Title forms), R3 (Change: the reference channel's own title frame), R5 (reuses the frames)
 */

import type { ChannelSnapshot, Video } from "../types.ts";
import type { Trait } from "./traits.ts";
import { TITLE_FRAMES, SHORTS_MAX_SECONDS } from "../config.ts";
import { STOPWORDS, words, NOT_PROPER } from "../text.ts";
import { splitMainPart, areEnglishTitles, ACRONYMS } from "./title-text.ts";
import { isShortVideo } from "../shorts.ts";

/**
 * Result structure for titleForms.
 */
export interface TitleFormsResult {
  measured: boolean;
  titles: number;
  traits: Array<{ id: string; label: string; seen: number }>;
  frames: Array<{ id: string; pattern: string; titles: string[] }>;
  notMeasured?: string;
  allTraitsForTopVsRest?: Array<{ id: string; label: string; seen: number }>;
}

/**
 * Compute title traits and repeated title frames.
 * Returns the spec's JSON shape.
 */
export function titleForms(snapshot: ChannelSnapshot): TitleFormsResult {
  const longFormVideos = snapshot.videos.filter((v) => !isShortVideo(v));
  
  if (longFormVideos.length === 0) {
    return {
      measured: false,
      titles: 0,
      traits: [],
      frames: [],
      notMeasured: "No long-form videos",
    };
  }

  const titles = longFormVideos.map((v) => v.title);
  
  const englishCheck = areEnglishTitles(titles);
  
  const allTraits = computeTitleTraits(longFormVideos, englishCheck);
  
  const frames = computeRepeatedFrames(titles, longFormVideos);
  
  if (!englishCheck) {
    return {
      measured: true,
      titles: titles.length,
      traits: allTraits.filter((t) => t.seen >= TITLE_FRAMES.minSeen && ["number", "brackets", "colon-or-dash", "words-short", "words-long"].includes(t.id)),
      frames,
      notMeasured: "Titles are not in English (language-dependent traits not measured)",
      allTraitsForTopVsRest: allTraits,
    };
  }

  return {
    measured: true,
    titles: titles.length,
    traits: allTraits.filter((t) => t.seen >= TITLE_FRAMES.minSeen),
    frames,
    allTraitsForTopVsRest: allTraits,
  };
}

/**
 * Definition of all title traits.
 * Each trait is defined once with its test function.
 */
interface TraitDefinition {
  id: string;
  has: (title: string) => boolean;
  languageDependent: boolean;
}

/** The title trait `you`: you, your, you're, yourself. Case-insensitive, whole words. */
export function titleAddressesViewer(title: string): boolean {
  return /\b(you|your|you're|yourself)\b/i.test(title);
}

/** Whether a draft title has one of the eight title traits. An unknown id is false. */
export function titleHasTrait(title: string, id: string): boolean {
  const found = TRAIT_DEFINITIONS.find((trait) => trait.id === id);
  return found ? found.has(title) : false;
}

const TRAIT_DEFINITIONS: TraitDefinition[] = [
  { id: "words-short", has: (t) => words(t).length <= TITLE_FRAMES.shortWords, languageDependent: false },
  { id: "words-long", has: (t) => words(t).length >= TITLE_FRAMES.longWords, languageDependent: false },
  { id: "number", has: (t) => words(t).some((w) => /^\d/.test(w)), languageDependent: false },
  { id: "question", has: (t) => t.endsWith("?") || /^(how|why|what|when|where|which|who|can|is|are|do|does|should)\b/i.test(t), languageDependent: true },
  { id: "you", has: titleAddressesViewer, languageDependent: true },
  { id: "caps-word", has: (t) => hasCapitalizedWord(t), languageDependent: true },
  { id: "brackets", has: (t) => /[()[\]]/.test(t), languageDependent: false },
  { id: "colon-or-dash", has: (t) => hasSeparator(t), languageDependent: false },
];

/**
 * Check if a title has a separator (colon or dash) that separates two parts.
 * Must not match ":" in timestamps like "10:30".
 */
function hasSeparator(title: string): boolean {
  const separators = [" : ", ": ", " - ", " – ", " — ", " | "];
  return separators.some((sep) => title.includes(sep));
}

/**
 * Compute all title traits for the channel.
 */
function computeTitleTraits(videos: Video[], measureLanguageTraits: boolean): Array<{ id: string; label: string; seen: number }> {
  const result: Array<{ id: string; label: string; seen: number }> = [];

  for (const traitDef of TRAIT_DEFINITIONS) {
    if (!measureLanguageTraits && traitDef.languageDependent) {
      continue;
    }
    const count = videos.filter((v) => traitDef.has(v.title)).length;
    result.push({
      id: traitDef.id,
      label: traitIdToLabel(traitDef.id),
      seen: count,
    });
  }

  return result;
}

/**
 * Check if a title contains a capitalized word that is not a known acronym.
 */
function hasCapitalizedWord(title: string): boolean {
  const titleWords = words(title);
  for (const word of titleWords) {
    if (word.length >= TITLE_FRAMES.capsMinLetters && word === word.toUpperCase() && /[A-Z]/.test(word)) {
      if (!ACRONYMS.has(word)) {
        return true;
      }
    }
  }
  return false;
}

/** The title-forms words for a trait id. An unknown id is returned unchanged. */
export function titleTraitLabel(id: string): string {
  return traitIdToLabel(id);
}

function traitIdToLabel(id: string): string {
  const labels: Record<string, string> = {
    "words-short": `${TITLE_FRAMES.shortWords} words or fewer`,
    "words-long": `${TITLE_FRAMES.longWords} words or more`,
    "number": "Contains a number",
    "question": "Question",
    "you": 'Addresses the viewer ("you")',
    "caps-word": "Contains a capitalized word",
    "brackets": "Contains brackets",
    "colon-or-dash": "Contains colon or dash separator",
  };
  return labels[id] ?? id;
}

/**
 * Compute repeated title frames.
 */
function computeRepeatedFrames(titles: string[], videos: Video[]): Array<{ id: string; pattern: string; titles: string[] }> {
  const mainParts = titles.map((t) => splitMainPart(t));
  
  const wordFreqs = computeWordFrequencies(titles);
  
  const properNouns = findProperNouns(titles);
  
  const totalTitles = titles.length;
  
  const maskedParts = mainParts.map((part) => maskTitle(part, wordFreqs, totalTitles, properNouns));
  
  const frameCounts = new Map<string, string[]>();
  maskedParts.forEach((masked, idx) => {
    const videoId = videos[idx]!.id;
    if (!frameCounts.has(masked)) {
      frameCounts.set(masked, []);
    }
    frameCounts.get(masked)!.push(videoId);
  });
  
  const minTitles = TITLE_FRAMES.minTitles;
  const minShare = TITLE_FRAMES.minShare;
  
  const frames: Array<{ id: string; pattern: string; titles: string[] }> = [];
  
  for (const [pattern, videoIds] of frameCounts.entries()) {
    if (videoIds.length >= minTitles && videoIds.length >= titles.length * minShare) {
      if (isValidFrame(pattern)) {
        frames.push({
          id: `frame-${frames.length}`,
          pattern,
          titles: videoIds,
        });
      }
    }
  }
  
  frames.sort((a, b) => {
    if (a.titles.length !== b.titles.length) {
      return b.titles.length - a.titles.length;
    }
    return a.pattern.localeCompare(b.pattern);
  });
  
  frames.forEach((f, i) => {
    f.id = `frame-${i}`;
  });
  
  return frames;
}

/**
 * Compute word frequencies across all titles.
 * Returns how many TITLES each word appears in (not total occurrences).
 */
function computeWordFrequencies(titles: string[]): Map<string, number> {
  const freqs = new Map<string, number>();
  
  for (const title of titles) {
    const titleWords = new Set(words(title).map((w) => w.toLowerCase()));
    for (const word of titleWords) {
      freqs.set(word, (freqs.get(word) ?? 0) + 1);
    }
  }
  
  return freqs;
}

/**
 * Mask a title according to the spec rules.
 */
function maskTitle(mainPart: string, wordFreqs: Map<string, number>, totalTitles: number, properNouns: Set<string>): string {
  const titleWords = words(mainPart);
  
  const masked: string[] = [];
  
  for (let i = 0; i < titleWords.length; i++) {
    const word = titleWords[i]!;
    const lower = word.toLowerCase();
    
    if (/^\d/.test(word)) {
      masked.push("[number]");
    } else if (properNouns.has(lower)) {
      if (masked.length === 0 || masked[masked.length - 1] !== "[name]") {
        masked.push("[name]");
      }
    } else if (word.length >= TITLE_FRAMES.ingMinLetters && word.endsWith("ing") && !STOPWORDS.has(lower)) {
      masked.push("[-ing word]");
    } else if (STOPWORDS.has(lower)) {
      masked.push(lower);
    } else {
      const freq = wordFreqs.get(lower) ?? 0;
      const share = freq / totalTitles;
      
      if (freq >= TITLE_FRAMES.keepWordMinTitles && share <= TITLE_FRAMES.keepWordMaxShare) {
        masked.push(lower);
      } else {
        masked.push("[…]");
      }
    }
  }
  
  const collapsed: string[] = [];
  for (const token of masked) {
    if (token === "[…]" && collapsed.length > 0 && collapsed[collapsed.length - 1] === "[…]") {
      continue;
    }
    collapsed.push(token);
  }
  
  return collapsed.join(" ");
}

/** A title whose longer words after the first, function words aside, all start with a capital. */
function isTitleCase(title: string): boolean {
  const mid = words(title).slice(1).filter((w) => w.length >= TITLE_FRAMES.titleCaseWordLetters && /^\p{L}/u.test(w) && !STOPWORDS.has(w.toLowerCase()));
  return mid.length >= TITLE_FRAMES.titleCaseMinWords && mid.every((w) => /^\p{Lu}/u.test(w));
}

/**
 * Find proper nouns: words that appear capitalized mid-title in at least TITLE_FRAMES.properNounMinTitles of the channel's titles.
 * Excludes words in NOT_PROPER (like "I" and "I'm") and stopwords. On a Title Case channel (at least
 * TITLE_FRAMES.titleCaseShare of titles), no word is a proper noun.
 */
function findProperNouns(titles: string[]): Set<string> {
  const properNouns = new Set<string>();
  // On a channel that writes titles in Title Case, a capital says nothing about a name: no word is taken as one.
  if (titles.filter(isTitleCase).length >= TITLE_FRAMES.titleCaseShare * titles.length) return properNouns;
  
  const capitalizedMidTitle = new Map<string, number>();
  
  for (const title of titles) {
    const titleWords = words(title);
    for (let i = 1; i < titleWords.length; i++) {
      const word = titleWords[i]!;
      if (/^[A-Z]/.test(word)) {
        const lower = word.toLowerCase();
        // A function word ("The", "Of") is never a name, however it is written.
        if (!NOT_PROPER.has(lower) && !STOPWORDS.has(lower)) {
          capitalizedMidTitle.set(lower, (capitalizedMidTitle.get(lower) ?? 0) + 1);
        }
      }
    }
  }
  
  for (const [word, count] of capitalizedMidTitle.entries()) {
    if (count >= TITLE_FRAMES.properNounMinTitles) {
      properNouns.add(word);
    }
  }
  
  return properNouns;
}

/**
 * Mask one title with the title-forms rules, using frequencies and proper nouns from `channelTitles` only.
 * The title is not added to those counts. The main part is `splitMainPart`.
 */
export function maskAgainstChannelTitles(title: string, channelTitles: readonly string[]): string {
  const titles = [...channelTitles];
  return maskTitle(splitMainPart(title), computeWordFrequencies(titles), titles.length, findProperNouns(titles));
}

/**
 * Check if a frame pattern is valid according to the spec.
 * A frame must have at least TITLE_FRAMES.frameMinTokens tokens and contain at least one kept content word or one slot.
 */
function isValidFrame(pattern: string): boolean {
  const tokens = pattern.split(/\s+/);
  if (tokens.length < TITLE_FRAMES.frameMinTokens) {
    return false;
  }
  
  const hasSlot = tokens.some((t) => t.startsWith("[") && t !== "[…]");
  const hasKeptWord = tokens.some((t) => !t.startsWith("[") && !STOPWORDS.has(t));
  
  return hasSlot || hasKeptWord;
}

/**
 * Convert titleForms result to Trait array for top-vs-rest comparison.
 * Returns every Part 1 trait and one frame:<id> trait per frame.
 */
export function titleTraits(result: TitleFormsResult): Trait[] {
  const traits: Trait[] = [];
  
  const allTraits = result.allTraitsForTopVsRest ?? result.traits;
  
  for (const trait of allTraits) {
    traits.push({
      id: trait.id,
      label: `Title ${traitIdToLabel(trait.id).toLowerCase()}`,
      phrase: traitIdToPhrase(trait.id),
      has: (video: Video) => checkTraitForVideo(trait.id, video),
    });
  }
  
  for (const frame of result.frames) {
    const videoIds = new Set(frame.titles);
    const frameNumber = frame.id.replace("frame-", "");
    traits.push({
      id: `frame:${frameNumber}`,
      label: `Title uses frame "${frame.pattern}"`,
      phrase: `use the title frame "${frame.pattern}"`,
      has: (video: Video) => videoIds.has(video.id),
    });
  }
  
  return traits;
}

/**
 * Convert trait ID to phrase for "N of M videos ... <phrase>".
 */
function traitIdToPhrase(id: string): string {
  const phrases: Record<string, string> = {
    "words-short": `have ${TITLE_FRAMES.shortWords} words or fewer in the title`,
    "words-long": `have ${TITLE_FRAMES.longWords} words or more in the title`,
    "number": "have a number in the title",
    "question": "have a question in the title",
    "you": 'address the viewer ("you") in the title',
    "caps-word": "have a capitalized word in the title",
    "brackets": "have brackets in the title",
    "colon-or-dash": "have a colon or dash separator in the title",
  };
  return phrases[id] ?? `have trait ${id}`;
}

/**
 * Check if a video has a specific trait.
 */
function checkTraitForVideo(traitId: string, video: Video): boolean {
  const traitDef = TRAIT_DEFINITIONS.find((t) => t.id === traitId);
  if (!traitDef) {
    return false;
  }
  return traitDef.has(video.title);
}
