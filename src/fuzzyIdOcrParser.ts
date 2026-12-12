import type { OcrCandidateMatch } from './types.ts'

const GLYPH_CONFUSION_MAP: Record<string, string> = {
  O: '0',
  o: '0',
  Q: '0',
  D: '0',
  I: '1',
  l: '1',
  '|': '1',
  '!': '1',
  Z: '2',
  z: '2',
  S: '5',
  s: '5',
  G: '6',
  b: '6',
  B: '8',
  g: '9',
  q: '9',
}

/**
 * Repairs common OCR character confusions inside numeric ID blocks
 * and strips whitespace/punctuation separators.
 */
export function normalizeOcrDigitToken(rawText: string): string {
  let mapped = ''
  for (const ch of rawText) {
    if (ch >= '0' && ch <= '9') {
      mapped += ch
    } else if (GLYPH_CONFUSION_MAP[ch]) {
      mapped += GLYPH_CONFUSION_MAP[ch]
    }
  }
  return mapped
}

/**
 * Validates structural encoding of a synthetic 16-digit ID string (PPKKCC DDMMYY XXXX):
 * - Province/regency prefix != '0000'
 * - Encoded day in 01..31 or 41..71
 * - Month in 01..12
 */
export function isValid16DigitStructure(digits: string): boolean {
  if (!/^\d{16}$/.test(digits)) {
    return false
  }
  if (digits.startsWith('0000')) {
    return false
  }
  const rawDay = Number.parseInt(digits.slice(6, 8), 10)
  const month = Number.parseInt(digits.slice(8, 10), 10)
  const normalizedDay = rawDay > 40 ? rawDay - 40 : rawDay

  return normalizedDay >= 1 && normalizedDay <= 31 && month >= 1 && month <= 12
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const prev = Array.from({ length: n + 1 }, (_, j) => j)

  for (let i = 1; i <= m; i += 1) {
    const curr = new Array<number>(n + 1).fill(0)
    curr[0] = i
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(
        prev[j]! + 1,
        curr[j - 1]! + 1,
        prev[j - 1]! + cost,
      )
    }
    for (let j = 0; j <= n; j += 1) {
      prev[j] = curr[j]!
    }
  }

  return prev[n]!
}

export function computeDigitSimilarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length)
  if (maxLen === 0) return 1
  const dist = levenshteinDistance(a, b)
  return Math.round((1 - dist / maxLen) * 1000) / 1000
}

/**
 * Evaluates raw OCR text lines from multiple OCR passes and selects the highest-scoring
 * fuzzy candidate against the registered 16-digit verification target.
 */
export function matchBestOcrIdCandidate(
  ocrLines: readonly string[],
  expected16Digits: string,
  minSimilarityThreshold = 0.875,
): OcrCandidateMatch | null {
  let best: OcrCandidateMatch | null = null

  for (const rawLine of ocrLines) {
    const tokens = rawLine.split(/\s+/)
    // Evaluate both the joined line digits and individual whitespace tokens
    const candidates = [rawLine, ...tokens]

    for (const chunk of candidates) {
      const normalizedDigits = normalizeOcrDigitToken(chunk)
      if (normalizedDigits.length < 14 || normalizedDigits.length > 18) {
        continue
      }

      const trimmed16 = normalizedDigits.slice(0, 16)
      const structurallyValid = isValid16DigitStructure(trimmed16)
      const similarityToExpected = computeDigitSimilarity(trimmed16, expected16Digits)
      const accepted = structurallyValid && similarityToExpected >= minSimilarityThreshold

      const entry: OcrCandidateMatch = {
        rawLine,
        normalizedDigits: trimmed16,
        structurallyValid,
        similarityToExpected,
        accepted,
      }

      if (
        !best ||
        entry.similarityToExpected > best.similarityToExpected ||
        (entry.similarityToExpected === best.similarityToExpected &&
          entry.structurallyValid &&
          !best.structurallyValid)
      ) {
        best = entry
      }
    }
  }

  return best
}
