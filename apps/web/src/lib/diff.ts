import { diffArrays } from "diff";

export type WordDiffSegment = {
  value: string;
  added?: boolean;
  removed?: boolean;
};

/** Whitespace-word tokenizer keeping punctuation attached cleanly (avoids `/FastAPI;` or `-based` splits).
 * Diffs full words so edits like `Python/FastAPI` -> `Python/FastAPI services` read like human prose. */
function tokenizeForHumans(text: string): string[] {
  const matches = text.match(/\S+|\s+/g);
  return matches ?? [];
}

export function computeWordDiff(original: string, proposed: string): WordDiffSegment[] {
  if (original === proposed) return [{ value: proposed }];

  const oldTokens = tokenizeForHumans(original);
  const newTokens = tokenizeForHumans(proposed);
  const changes = diffArrays(oldTokens, newTokens);

  const merged: WordDiffSegment[] = [];
  for (const part of changes) {
    const value = part.value.join("");
    const added = Boolean(part.added);
    const removed = Boolean(part.removed);
    const prev = merged[merged.length - 1];
    if (prev && prev.added === added && prev.removed === removed) {
      prev.value += value;
    } else {
      merged.push({ value, added, removed });
    }
  }

  // Trim trailing/leading whitespace inside inline badges so pills hug words neatly
  const normalized: WordDiffSegment[] = [];
  for (const seg of merged) {
    if (!seg.added && !seg.removed) {
      normalized.push(seg);
      continue;
    }
    const lead = seg.value.match(/^\s+/)?.[0] ?? "";
    const trail = seg.value.match(/\s+$/)?.[0] ?? "";
    const core = seg.value.trim();
    if (!core) {
      normalized.push({ value: seg.value });
      continue;
    }
    if (lead) normalized.push({ value: lead });
    normalized.push({ value: core, added: seg.added, removed: seg.removed });
    if (trail) normalized.push({ value: trail });
  }
  return normalized;
}

/**
 * Returns the proportion [0..1] of non-whitespace word tokens changed between original and proposed.
 * High change ratios (>0.42, e.g. full summary rewrites) read much better as stacked Before/After
 * than interleaved red/green word soup.
 */
export function computeChangeRatio(original: string, proposed: string): number {
  const oldWords = original.trim().split(/\s+/).filter(Boolean);
  const newWords = proposed.trim().split(/\s+/).filter(Boolean);
  if (oldWords.length === 0 && newWords.length === 0) return 0;
  if (original.trim() === proposed.trim()) return 0;

  const parts = diffArrays(oldWords, newWords);
  let unchanged = 0;
  let total = 0;
  for (const part of parts) {
    const len = part.value.length;
    total += len;
    if (!part.added && !part.removed) {
      unchanged += len;
    }
  }
  if (total === 0) return 0;
  return 1 - unchanged / total;
}
