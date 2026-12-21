// Copied from unslop-channel@53cd10c (src/text.ts).
/** Small text utilities. No dependencies, no network. */

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;

export function words(s: string): string[] {
  return s.normalize("NFC").match(WORD) ?? [];
}

export function sentences(s: string): string[] {
  return s
    .split(/(?<=[.?!…])\s+|\n+/)
    .map((x) => x.trim())
    .filter((x) => words(x).length > 0);
}

const isNumber = (w: string) => /^\p{N}/u.test(w);
const isCapitalized = (w: string) => /^\p{Lu}/u.test(w);
export const NOT_PROPER = new Set(["i", "i'm", "i’m", "i'll", "i’ll", "i've", "i’ve", "i'd", "i’d"]);

/**
 * Tokens for script comparison. Numbers become "#" and proper nouns become "@",
 * so two scripts that differ only in the names and figures dropped into a
 * template still look alike. A word counts as a proper noun when it appears
 * capitalized in the middle of a sentence anywhere in the text.
 */
export function maskedTokens(text: string): string[] {
  const proper = new Set<string>();
  const perSentence = sentences(text).map((s) => words(s));
  for (const ws of perSentence) {
    ws.forEach((w, i) => {
      const low = w.toLowerCase();
      if (i > 0 && isCapitalized(w) && !NOT_PROPER.has(low)) proper.add(low);
    });
  }
  const out: string[] = [];
  for (const ws of perSentence) {
    for (const w of ws) {
      const low = w.toLowerCase();
      const tok = isNumber(w) ? "#" : proper.has(low) ? "@" : low;
      if (tok === "@" && out[out.length - 1] === "@") continue;
      out.push(tok);
    }
  }
  return out;
}

export function plainTokens(text: string): string[] {
  return words(text).map((w) => w.toLowerCase());
}

export function shingles(tokens: string[], k: number): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + k <= tokens.length; i++) out.add(tokens.slice(i, i + k).join(" "));
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const x of small) if (big.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Longest common subsequence, returned as the shared tokens in order. */
export function lcs(a: string[], b: string[]): string[] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push(a[i]!);
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}

/** Function words. A title frame made only of these ("Why do we ...?") is not a template. */
/**
 * Vietnamese function words and fillers, one syllable each, since Vietnamese words are written syllable by syllable.
 * Also their plain-letter spellings that show up in hashtags ("minh", "khong").
 */
const VI_STOPWORDS = `và của là có không những các một được cho với này đó đấy ấy kia đây khi thì mà để
  người làm mình bạn tôi ta chúng họ em anh chị nó cũng đã đang sẽ rất nhiều lại lúc sao gì nào ai đâu bao nhiêu
  thế như vì nên nếu hay hoặc nhưng ra vào lên xuống đi đến từ trong ngoài trên dưới về theo sau trước giữa
  bị bởi còn chỉ vẫn đều nữa rồi thôi nhé nha ạ à ơi vậy thật quá hơn nhất mới cái chiếc việc điều sự
  phải muốn biết nói thấy cần thể nhau mọi tất cả hết luôn đúng chưa đừng hãy cùng bằng tại do qua kiểu
  minh khong nhung cua nguoi lam`
  .split(/\s+/)
  .filter(Boolean);

export const STOPWORDS = new Set(
  `a an the and or but nor so yet if then than that this these those there here
  of in on at by for from to into onto with without within about over under after before between through during against across around behind beyond near off out up down
  is are was were be been being am do does did done doing have has had having can could will would shall should may might must
  i you he she it we they me him her us them my your his its our their mine yours ours theirs myself yourself
  who whom whose what which when where why how
  not no never ever always only just also too very more most much many some any all each every both few less least own same such still even really actually
  as s t don't doesn't didn't can't won't isn't aren't wasn't weren't it's that's you're we're they're i'm`
    .split(/\s+/)
    .filter(Boolean)
    .concat(VI_STOPWORDS),
);

export function round(x: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}

/**
 * Map a "how bad" ratio onto a 0-100 score with fixed anchor points:
 * 0 -> 100, reviewAt -> 70, failAt -> 40, 1 -> 0. Linear in between.
 */
export function scoreFromRatio(x: number, reviewAt: number, failAt: number): number {
  const lerp = (x0: number, y0: number, x1: number, y1: number) =>
    x1 === x0 ? y1 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  let s: number;
  if (x <= 0) s = 100;
  else if (x < reviewAt) s = lerp(0, 100, reviewAt, 70);
  else if (x < failAt) s = lerp(reviewAt, 70, failAt, 40);
  else if (x < 1) s = lerp(failAt, 40, 1, 0);
  else s = 0;
  return Math.round(s);
}

export function levelFromScore(score: number): "pass" | "review" | "fail" {
  return score > 70 ? "pass" : score > 40 ? "review" : "fail";
}

export function domainOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}
