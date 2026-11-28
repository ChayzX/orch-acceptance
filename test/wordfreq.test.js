import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tokenize, countWords, topWords } from '../src/wordfreq.js';

const counts = (text, options) => Object.fromEntries(countWords(text, options));
const ranked = (text, options) => topWords(text, options).map(({ word, count }) => [word, count]);

test('tokenize lowercases and keeps order of appearance', () => {
  assert.deepEqual(tokenize('The the THE'), ['the', 'the', 'the']);
  assert.deepEqual(counts('The the THE'), { the: 3 });
});

test('apostrophes are kept only between letters or numbers', () => {
  assert.deepEqual(counts("don't Don't"), { "don't": 2 });
  assert.deepEqual(counts("'quoted' rock'n'roll ''"), { quoted: 1, "rock'n'roll": 1 });
  assert.deepEqual(tokenize("a''b dogs' '90s"), ['a', 'b', 'dogs', '90s']);
});

test('U+2019 joins like an ASCII apostrophe and is output as one', () => {
  assert.deepEqual(counts('don\u2019t don\'t DON\u2019T'), { "don't": 3 });
  assert.deepEqual(tokenize('rock\u2019n\u2019roll'), ["rock'n'roll"]);
  assert.deepEqual(tokenize('\u2018quoted\u2019 dogs\u2019 \u201990s'), ['quoted', 'dogs', '90s']);
  assert.deepEqual(tokenize('a\u2019\u2019b'), ['a', 'b']);
  assert.deepEqual(tokenize("a\u2019'b"), ['a', 'b']);
});

test('U+2018 still separates words', () => {
  assert.deepEqual(tokenize('don\u2018t'), ['don', 't']);
});

test('minLength counts a U+2019 apostrophe as one code point', () => {
  assert.deepEqual(counts('don\u2019t', { minLength: 5 }), { "don't": 1 });
  assert.equal(countWords('don\u2019t', { minLength: 6 }).size, 0);
});

test('Unicode letters and digits form words', () => {
  assert.deepEqual(counts('café Café naïve'), { café: 2, naïve: 1 });
  assert.deepEqual(counts('Straße 2024 x2 a-b a_b'), { straße: 1, 2024: 1, x2: 1, a: 2, b: 2 });
});

test('composed and decomposed accents count as the same word', () => {
  assert.deepEqual(counts('café café'), { 'café': 2 });
});

test('lowercasing does not split a word', () => {
  assert.deepEqual(tokenize('İstanbul'), ['i̇stanbul']);
});

test('combining marks after a letter or number stay in the word', () => {
  // Devanagari vowel signs (Mc) and virama (Mn) have no precomposed forms.
  assert.deepEqual(tokenize('हिन्दी भाषा'), ['हिन्दी', 'भाषा']);
  // q + U+0301 has no precomposed form either.
  assert.deepEqual(tokenize('q́uux'), ['q́uux']);
  // Arabic harakat, Thai vowel and tone marks.
  assert.deepEqual(tokenize('كَتَبَ ไม้'), ['كَتَبَ', 'ไม้']);
  assert.deepEqual(tokenize("q́'q́"), ["q́'q́"]);
  assert.deepEqual(tokenize('2́'), ['2́']);
});

test('upper-case and lower-case forms with combining marks count together', () => {
  assert.deepEqual(counts('İstanbul i̇stanbul'), { 'i̇stanbul': 2 });
  assert.equal(countWords('İstanbul i̇stanbul').size, 1);
});

test('tokenizing the output again yields the same words', () => {
  const text = "İstanbul हिन्दी Q́UUX café don’t كَتَبَ Straße";
  const words = tokenize(text);
  assert.deepEqual(tokenize(words.join(' ')), words);
});

test('a combining mark never forms a word on its own', () => {
  for (const text of ['́', '́̂', ' ि ', "'́'", '⃣']) {
    assert.deepEqual(tokenize(text), []);
  }
  // A leading mark is dropped; a mark after an apostrophe does not join.
  assert.deepEqual(tokenize('́ab'), ['ab']);
  assert.deepEqual(tokenize("a'́b"), ['a', 'b']);
});

test('emoji presentation characters are not part of a word', () => {
  // Keycap: digit + VS16 + U+20E3 (enclosing mark).
  assert.deepEqual(tokenize('1️⃣ a⃝'), ['1', 'a']);
  assert.deepEqual(tokenize('love❤️you'), ['love', 'you']);
  assert.deepEqual(tokenize('a️ b︎'), ['a', 'b']);
});

test('punctuation, whitespace, emoji and symbols are never part of a word', () => {
  assert.deepEqual(tokenize('one,two.\tthree\n🎉four€five+six—seven’eight'),
    ['one', 'two', 'three', 'four', 'five', 'six', "seven'eight"]);
});

test('empty or wordless input yields no words', () => {
  for (const text of ['', '  \n', "'' -- !"]) {
    assert.deepEqual(tokenize(text), []);
    assert.deepEqual(topWords(text), []);
    assert.equal(countWords(text).size, 0);
  }
});

test('ranks by count descending, then word ascending', () => {
  assert.deepEqual(ranked('b a b c a b'), [['b', 3], ['a', 2], ['c', 1]]);
  assert.deepEqual(ranked('z y x'), [['x', 1], ['y', 1], ['z', 1]]);
  assert.deepEqual(topWords('a'), [{ word: 'a', count: 1 }]);
});

test('ties are ordered by code point, not UTF-16 code unit or locale', () => {
  // U+FF41 sorts before U+10428 by code point but after it by code unit.
  assert.deepEqual(tokenize('\u{10428} ａ'), ['\u{10428}', 'ａ']);
  assert.deepEqual(topWords('\u{10428} ａ é z ab a').map((entry) => entry.word),
    ['a', 'ab', 'z', 'é', 'ａ', '\u{10428}']);
});

test('top defaults to 10 and limits the result', () => {
  const text = 'a b c d e f g h i j k l';
  assert.equal(topWords(text).length, 10);
  assert.deepEqual(ranked(text, { top: 2 }), [['a', 1], ['b', 1]]);
  assert.equal(topWords(text, { top: 100 }).length, 12);
});

test('minLength filters short words', () => {
  assert.deepEqual(ranked('a an the then', { minLength: 3 }), [['the', 1], ['then', 1]]);
  assert.deepEqual(counts('a an the then', { minLength: 3 }), { the: 1, then: 1 });
});

test('minLength filters before the top cut', () => {
  assert.deepEqual(ranked('aa aa aa word', { top: 1, minLength: 4 }), [['word', 1]]);
});

test('minLength counts code points', () => {
  assert.deepEqual(tokenize('\u{10428}'), ['\u{10428}']);
  assert.equal(countWords('\u{10428}', { minLength: 2 }).size, 0);
});

test('invalid top and minLength values throw', () => {
  const cases = [
    [RangeError, [0, -1, 1.5, NaN, Infinity]],
    [TypeError, ['3', 'x', '', true, null, 1n, {}]],
  ];
  for (const [error, values] of cases) {
    for (const value of values) {
      assert.throws(() => topWords('a', { top: value }), error);
      assert.throws(() => topWords('a', { minLength: value }), error);
      assert.throws(() => countWords('a', { minLength: value }), error);
    }
  }
});

test('non-string text throws TypeError', () => {
  for (const text of [undefined, null, 1, Buffer.from('a')]) {
    assert.throws(() => tokenize(text), TypeError);
    assert.throws(() => countWords(text), TypeError);
    assert.throws(() => topWords(text), TypeError);
  }
});

test('core module has no reference to process, fs or console', () => {
  const source = readFileSync(new URL('../src/wordfreq.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\b(process|fs|console)\b/);
});
