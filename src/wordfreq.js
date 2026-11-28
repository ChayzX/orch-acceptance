// Pure tokenize/count/rank logic. No I/O.

// A word part starts with a letter or number and may continue with letters, numbers and
// combining marks (vowel signs, viramas, accents, tone marks). Enclosing marks such as the
// emoji keycap U+20E3 are not part of a word. A single apostrophe is kept only between
// two parts, so a mark or an apostrophe never forms a word on its own.
const PART = String.raw`[\p{L}\p{N}][\p{L}\p{N}\p{Mn}\p{Mc}]*`;
const WORD = new RegExp(`${PART}(?:'${PART})*`, 'gu');
// Variation selectors only pick a glyph style (e.g. emoji vs text) and are dropped.
const VARIATION_SELECTOR = /\p{Variation_Selector}/gu;

/**
 * Split text into lowercased words, in order of appearance.
 * Text is NFC-normalized first, so composed and decomposed accents match.
 * Combining marks after a letter or number stay in the word.
 * U+2019 is treated as, and output as, the ASCII apostrophe.
 * @param {string} text
 * @returns {string[]}
 * @throws {TypeError} if text is not a string
 */
export function tokenize(text) {
  if (typeof text !== 'string') {
    throw new TypeError('text must be a string');
  }
  const words = text
    .normalize('NFC')
    .replace(VARIATION_SELECTOR, '')
    .replaceAll('\u2019', "'")
    .match(WORD) ?? [];
  // Lowercasing can add combining marks (e.g. 'İ' -> 'i̇'); NFC again keeps the output
  // in the same form as normalized input, so a word re-read from output counts the same.
  return words.map((word) => word.toLowerCase().normalize('NFC'));
}

/**
 * Count the words that have at least minLength code points.
 * @param {string} text
 * @param {{minLength?: number}} [options]
 * @returns {Map<string, number>}
 * @throws {TypeError|RangeError} on invalid input
 */
export function countWords(text, { minLength = 1 } = {}) {
  assertPositiveInteger('minLength', minLength);
  const counts = new Map();
  for (const word of tokenize(text)) {
    if ([...word].length >= minLength) {
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * Return the most frequent words: count descending, then word ascending by code point.
 * The minLength filter is applied before the top cut.
 * @param {string} text
 * @param {{top?: number, minLength?: number}} [options]
 * @returns {Array<{word: string, count: number}>}
 * @throws {TypeError|RangeError} on invalid input
 */
export function topWords(text, { top = 10, minLength = 1 } = {}) {
  assertPositiveInteger('top', top);
  return Array.from(countWords(text, { minLength }), ([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || compareCodePoints(a.word, b.word))
    .slice(0, top);
}

/**
 * Placeholder used by the scaffold CLI entry point. Always returns an empty list.
 * @returns {Array<{word: string, count: number}>}
 */
export function wordfreq() {
  return [];
}

function assertPositiveInteger(name, value) {
  if (typeof value !== 'number') {
    throw new TypeError(`${name} must be an integer >= 1`);
  }
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${name} must be an integer >= 1, got ${value}`);
  }
}

// The < operator compares UTF-16 code units, which misorders characters outside the BMP.
function compareCodePoints(a, b) {
  const left = Array.from(a, (char) => char.codePointAt(0));
  const right = Array.from(b, (char) => char.codePointAt(0));
  const shared = Math.min(left.length, right.length);
  for (let i = 0; i < shared; i += 1) {
    if (left[i] !== right[i]) {
      return left[i] - right[i];
    }
  }
  return left.length - right.length;
}
