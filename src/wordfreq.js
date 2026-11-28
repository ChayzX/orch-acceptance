// Pure tokenize/count/rank logic. No I/O.

// Runs of letters and numbers. A single apostrophe is kept only between two such runs.
const WORD = /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu;

/**
 * Split text into lowercased words, in order of appearance.
 * Text is NFC-normalized first, so composed and decomposed accents match.
 * U+2019 is treated as, and output as, the ASCII apostrophe.
 * @param {string} text
 * @returns {string[]}
 * @throws {TypeError} if text is not a string
 */
export function tokenize(text) {
  if (typeof text !== 'string') {
    throw new TypeError('text must be a string');
  }
  // Match before lowercasing: lowercasing can add combining marks (e.g. 'İ'),
  // which would otherwise split a word.
  const words = text.normalize('NFC').replaceAll('\u2019', "'").match(WORD) ?? [];
  return words.map((word) => word.toLowerCase());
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
