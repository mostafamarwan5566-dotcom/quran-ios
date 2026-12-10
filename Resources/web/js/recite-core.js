/* Recitation (تسميع) matching: builds the expected word list for a surah and
   aligns what the speech model heard against it. No DOM here so it can be
   tested under Node as well. */
(function (root) {
  'use strict';

  const BASMALA_WORDS = 4;
  const ISTIADHA = 'أعوذ بالله من الشيطان الرجيم';
  const BASMALA_PLAIN = 'بسم الله الرحمن الرحيم';

  // Same folding as the search index: no diacritics, one alef, ى→ي, ة→ه…
  function normalize(value) {
    return String(value || '')
      .replace(/[ٲٳ]/g, 'ا')
      .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[^ء-ي]/g, '');
  }

  // Uthmani spellings that drop a long alef (ٱلْعَـٰلَمِينَ): read the dagger alef as ا.
  function normalizeDagger(value) {
    return normalize(String(value || '').replace(/ٰ/g, 'ا'));
  }

  function splitWords(text) {
    return String(text || '')
      .split(/\s+/)
      .filter((word) => word && normalize(word));
  }

  function distance(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let prev = new Array(b.length + 1);
    let cur = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j += 1) prev[j] = j;
    for (let i = 1; i <= a.length; i += 1) {
      cur[0] = i;
      for (let j = 1; j <= b.length; j += 1) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      [prev, cur] = [cur, prev];
    }
    return prev[b.length];
  }

  // How many letters may differ before a heard word counts as a different
  // word. Short words must match exactly; longer ones forgive the model's
  // occasional slip on a single letter.
  function allowed(length) {
    if (length <= 3) return 0;
    if (length <= 6) return 1;
    return 2;
  }

  // Hamza is the letter the model most often writes on a different seat
  // (يؤوده / يأوده), so a second comparison ignores it altogether.
  function dropHamza(value) {
    return normalize(String(value || '').replace(/[أإؤئءٕٔ]/g, ''));
  }

  // «فربطنا» for «وربطنا», «تعلمون» for «يعلمون», «قالوا» for «وقالوا»: one
  // letter apart, but that letter is a different word in front of the same
  // stem — a real mistake in the recitation, not the model's spelling.
  const PREFIXES = 'وفبلكتينسا';
  function prefixSlip(key, heard) {
    if (key.length === heard.length) {
      return (
        key[0] !== heard[0] &&
        key.slice(1) === heard.slice(1) &&
        PREFIXES.includes(key[0]) &&
        PREFIXES.includes(heard[0])
      );
    }
    const [long, short] = key.length > heard.length ? [key, heard] : [heard, key];
    return long.length === short.length + 1 && long.slice(1) === short && 'وف'.includes(long[0]);
  }

  function closeEnough(heard, keys, exact) {
    if (!heard) return false;
    for (const key of keys) {
      if (exact) {
        if (key === heard) return true;
        continue;
      }
      if (!key) continue;
      if (key === heard) return true;
      const limit = allowed(Math.max(key.length, heard.length));
      if (!limit || Math.abs(key.length - heard.length) > limit || distance(key, heard) > limit) continue;
      if (prefixSlip(key, heard)) continue;
      return true;
    }
    return false;
  }

  /* ------------------------------------------------------------ word lists */

  // Pairs the Uthmani words (what the page shows) with the plain spelling of
  // the same ayah. Usually one-to-one; يَـٰٓأَيُّهَا is two plain words.
  function pairWords(uthmani, plain) {
    const n = uthmani.length;
    const m = plain.length;
    if (n === m) return uthmani.map((word, i) => [plain[i]]);
    const INF = 1e9;
    const cost = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(INF));
    const move = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
    cost[0][0] = 0;
    const u = uthmani.map(normalizeDagger);
    const uPlain = uthmani.map(normalize);
    const p = plain.map(normalize);
    const score = (a, b, c) => Math.min(distance(a, b), distance(c, b));
    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; j <= m; j += 1) {
        const base = cost[i][j];
        if (base === INF) continue;
        const steps = [];
        if (i < n && j < m) steps.push([1, 1, score(u[i], p[j], uPlain[i])]);
        if (i < n && j + 1 < m) steps.push([1, 2, score(u[i], p[j] + p[j + 1], uPlain[i])]);
        if (i < n) steps.push([1, 0, 3 + u[i].length]);
        if (j < m) steps.push([0, 1, 3 + p[j].length]);
        for (const [di, dj, c] of steps) {
          if (base + c < cost[i + di][j + dj]) {
            cost[i + di][j + dj] = base + c;
            move[i + di][j + dj] = [di, dj];
          }
        }
      }
    }
    const pairs = new Array(n).fill(null).map(() => []);
    let i = n;
    let j = m;
    while (i > 0 || j > 0) {
      const step = move[i][j];
      if (!step) break;
      const [di, dj] = step;
      if (di) pairs[i - 1] = plain.slice(j - dj, j);
      i -= di;
      j -= dj;
    }
    return pairs;
  }

  function makeKeys(uthmani, plainWords) {
    const keys = new Set([normalize(uthmani), normalizeDagger(uthmani)]);
    if (plainWords && plainWords.length) {
      keys.add(plainWords.map(normalize).join(''));
      keys.add(plainWords.map(dropHamza).join(''));
    }
    // In connected recitation the hamzat al-wasl is silent, so «عبدهِ ٱلكتاب»
    // sounds like «عبدهِ لكتاب» and the model often writes just «كتاب»;
    // likewise «وٱشتعل» → «وشتعل». Accept the word without that alef / ال.
    for (const key of [...keys]) {
      const wasl = /^([وفبكل]?)ا(ل?)(.{2,})$/.exec(key);
      if (!wasl) continue;
      keys.add(wasl[1] + wasl[2] + wasl[3]);
      if (wasl[2]) keys.add(wasl[1] + wasl[3]);
    }
    keys.delete('');
    return [...keys];
  }

  // The opening letters (الٓمٓ، كٓهيعٓصٓ…) are read as letter names, which the
  // speech model can't write back; they're never counted as a mistake.
  const LETTERS = new Set(['الم', 'المص', 'الر', 'المر', 'كهيعص', 'طه', 'طسم', 'طس', 'يس', 'ص', 'حم', 'عسق', 'ق', 'ن']);
  const LETTER_SURAHS = new Set([
    2, 3, 7, 10, 11, 12, 13, 14, 15, 19, 20, 26, 27, 28, 29, 30, 31, 32, 36, 38, 40, 41, 42, 43, 44, 45, 46, 50, 68,
  ]);

  function optionalUnits(text, kind, surah) {
    return text.split(' ').map((word) => ({
      surah,
      ayah: 0,
      word: -1,
      text: word,
      keys: [normalize(word)],
      optional: true,
      kind,
    }));
  }

  /* Expected units for one surah. `ayahs` are the Uthmani ayahs the reader
     shows ({ n, text }); `plain` the imla'i text of the same surah. The
     isti'adha and a basmala before the first ayah are optional: say them or
     not. In al-Fatiha the basmala is ayah 1 itself, so it isn't optional. */
  function buildSurahUnits(surah, ayahs, plain, options = {}) {
    const units = [];
    if (options.istiadha) units.push(...optionalUnits(ISTIADHA, 'istiadha', surah));
    const fromAyah = options.fromAyah || 1;
    if (surah !== 9 && !(surah === 1 && fromAyah === 1)) {
      units.push(...optionalUnits(BASMALA_PLAIN, 'basmala', surah));
    }
    const basmalaUthmani = options.basmala || '';
    for (const ayah of ayahs) {
      if (options.fromAyah && ayah.n < options.fromAyah) continue;
      let text = ayah.text;
      let plainText = plain && plain[ayah.n - 1] ? plain[ayah.n - 1] : '';
      if (surah !== 1 && ayah.n === 1) {
        if (basmalaUthmani && text.startsWith(`${basmalaUthmani} `)) text = text.slice(basmalaUthmani.length + 1);
        const plainWords = plainText.split(' ');
        if (plainWords.length > BASMALA_WORDS && normalize(plainWords.slice(0, BASMALA_WORDS).join('')) === normalize(BASMALA_PLAIN)) {
          plainText = plainWords.slice(BASMALA_WORDS).join(' ');
        }
      }
      const words = splitWords(text);
      const plainWords = splitWords(plainText);
      const pairs = plainWords.length ? pairWords(words, plainWords) : words.map(() => []);
      words.forEach((word, index) => {
        units.push({
          surah,
          ayah: ayah.n,
          word: index,
          last: index === words.length - 1,
          text: word,
          keys: makeKeys(word, pairs[index]),
          ...(ayah.n <= 2 && index === 0 && LETTER_SURAHS.has(surah) && LETTERS.has(normalize(word))
            ? { optional: true, kind: 'letters' }
            : { optional: false, kind: 'word' }),
        });
      });
    }
    return units;
  }

  /* -------------------------------------------------------------- alignment */

  /* Aligns heard words against the units around `pointer` (the next word
     expected). Starting anywhere in [pointer − back, pointer + ahead] is free:
     the reciter may restart a few words earlier, and `ahead` lets a caller
     look for someone who skipped ahead. Optional units (basmala, isti'adha)
     cost nothing to leave out. Returns the cheapest edit path as ops:
     match / sub (wrong word) / del (skipped word) / ins (extra word). */
  function align(units, pointer, heardWords, options = {}) {
    const back = Math.max(0, options.back || 0);
    const ahead = Math.max(0, options.ahead || 0);
    const start = Math.max(0, pointer - back);
    const freeUntil = Math.min(units.length, pointer + ahead);
    const raw = heardWords.filter((word) => normalize(word));
    const heard = raw.map(normalize);
    const m = heard.length;
    if (!m) return { ops: [], start, heard: raw, cost: 0 };
    const end = Math.min(units.length, freeUntil + m * 2 + 6);
    const n = end - start;
    const INF = 1e9;
    const width = m + 1;
    const cost = new Float64Array((n + 1) * width).fill(INF);
    const from = new Int32Array((n + 1) * width).fill(-1);
    const kind = new Int8Array((n + 1) * width);
    const at = (i, j) => i * width + j;

    for (let i = 0; i <= freeUntil - start; i += 1) cost[at(i, 0)] = 0;

    const bare = raw.map(dropHamza);
    // `strict`: every letter has to be right (hamza seats aside).
    const strict = Boolean(options.strict);
    const unitMatch = (i, j) =>
      closeEnough(heard[j], units[start + i].keys, strict) || closeEnough(bare[j], units[start + i].keys, strict);
    // Joined words must match exactly, or a word would swallow its neighbour.
    const pairMatch = (i, j) => closeEnough(heard[j] + heard[j + 1], units[start + i].keys, true);
    const twoUnitMatch = (i, j) => {
      const next = units[start + i + 1];
      if (!next) return false;
      const joined = [];
      for (const a of units[start + i].keys) for (const b of next.keys) joined.push(a + b);
      return closeEnough(heard[j], joined, true);
    };

    const relax = (i, j, ni, nj, c, k) => {
      const index = at(ni, nj);
      const value = cost[at(i, j)] + c;
      if (value < cost[index] - 1e-9) {
        cost[index] = value;
        from[index] = at(i, j);
        kind[index] = k;
      }
    };

    // kinds: 1 match, 2 sub, 3 del, 4 ins, 5 two heard → one unit, 6 one heard → two units
    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; j <= m; j += 1) {
        if (cost[at(i, j)] >= INF) continue;
        if (i < n && j < m) {
          if (unitMatch(i, j)) relax(i, j, i + 1, j + 1, 0, 1);
          else relax(i, j, i + 1, j + 1, 1, 2);
        }
        if (i < n && j + 1 < m && pairMatch(i, j)) relax(i, j, i + 1, j + 2, 0, 5);
        if (i + 1 < n && j < m && twoUnitMatch(i, j)) relax(i, j, i + 2, j + 1, 0, 6);
        if (i < n) relax(i, j, i + 1, j, units[start + i].optional ? 0 : 1, 3);
        if (j < m) relax(i, j, i, j + 1, 1.05, 4);
      }
    }

    // Equal cost → prefer the furthest end, so a repeated refrain such as
    // «فبأي آلاء ربكما تكذبان» moves forward instead of matching the last one.
    let bestI = -1;
    let best = INF;
    for (let i = 0; i <= n; i += 1) {
      const value = cost[at(i, m)];
      if (value <= best + 1e-9) {
        best = Math.min(best, value);
        bestI = i;
      }
    }
    if (bestI < 0) return { ops: [], start, heard: raw, cost: INF };

    const ops = [];
    let index = at(bestI, m);
    while (from[index] >= 0) {
      const i = Math.floor(index / width);
      const j = index % width;
      const k = kind[index];
      const prev = from[index];
      const pi = Math.floor(prev / width);
      const pj = prev % width;
      if (k === 1 || k === 2) ops.push({ type: k === 1 ? 'match' : 'sub', unit: start + pi, heard: pj, word: raw[pj] });
      else if (k === 5) ops.push({ type: 'match', unit: start + pi, heard: pj + 1, word: `${raw[pj]} ${raw[pj + 1]}` });
      else if (k === 6) {
        ops.push({ type: 'match', unit: start + pi, heard: pj, word: raw[pj] });
        ops.push({ type: 'match', unit: start + pi + 1, heard: pj, word: raw[pj] });
      } else if (k === 3) ops.push({ type: 'del', unit: start + pi, heard: pj - 1 });
      else if (k === 4) ops.push({ type: 'ins', unit: start + pi - 1, heard: pj, word: raw[pj] });
      index = prev;
      void i;
      void j;
    }
    ops.reverse();
    // Deletions before the first heard word are just "started later" when
    // they're behind the pointer; trailing ones never happen (semi-global).
    while (ops.length && ops[0].type === 'del' && ops[0].unit < pointer) ops.shift();
    return { ops, start, heard: raw, cost: best };
  }

  /* Turns one pass of the speech model into decisions.
     - Words at/after the pointer that matched become 'ok' once the model
       has heard at least one more word after them (the last heard word may
       be cut off mid-way), or at a pause (`final`).
     - A wrong or skipped word is only decided when the reciter clearly went
       on past it (`settle` matched words after it), or at a pause.
     - Trailing wrong words with nothing matched after them count at a pause
       only when `trailing` is set (the caller trusts the model's confidence).
     - Matches behind the pointer are the reciter repeating; they can turn an
       earlier mistake into 'fixed'.
     Returns { commits: [{ unit, status, heard }], pointer, provisional, newMatches }. */
  function interpret(units, pointer, result, options = {}) {
    const ops = result.ops || [];
    const heardCount = (result.heard || []).length;
    const final = Boolean(options.final);
    const settle = options.settle || 2;
    const stableHeard = final ? heardCount - 1 : heardCount - 2;

    const commits = [];
    const repeats = [];
    const provisional = [];
    let newMatches = 0;
    const forward = ops.filter((op) => op.type !== 'ins' && op.unit >= pointer);
    for (const op of ops) {
      if (op.type === 'match' && op.unit < pointer) repeats.push(op.unit);
    }

    // Index (within `forward`) of the last match we're allowed to settle.
    let settledUpTo = -1;
    for (let k = forward.length - 1; k >= 0; k -= 1) {
      if (forward[k].type === 'match' && forward[k].heard <= stableHeard) {
        settledUpTo = k;
        break;
      }
    }

    // Mistakes need `settle` stable matches after them (or a pause).
    let lastOk = -1;
    for (let k = 0; k <= settledUpTo; k += 1) {
      const op = forward[k];
      if (op.type === 'match' || units[op.unit].optional) {
        lastOk = k;
        continue;
      }
      let after = 0;
      for (let x = k + 1; x <= settledUpTo; x += 1) if (forward[x].type === 'match') after += 1;
      if (!final && after < settle) break;
      lastOk = k;
    }

    for (let k = 0; k <= lastOk; k += 1) {
      const op = forward[k];
      const unit = units[op.unit];
      if (op.type === 'match') {
        commits.push({ unit: op.unit, status: 'ok', heard: op.word });
        if (!unit.optional) newMatches += 1;
      } else if (!unit.optional) {
        commits.push({ unit: op.unit, status: op.type === 'sub' ? 'wrong' : 'missed', heard: op.word || '' });
      }
    }

    // A pause after a wrong word with nothing correct after it.
    if (final && options.trailing) {
      for (let k = lastOk + 1; k < forward.length; k += 1) {
        const op = forward[k];
        if (op.type !== 'sub' || units[op.unit].optional) break;
        commits.push({ unit: op.unit, status: 'wrong', heard: op.word || '' });
        lastOk = k;
        break;
      }
    }

    let next = pointer;
    for (const commit of commits) next = Math.max(next, commit.unit + 1);
    for (let k = lastOk + 1; k < forward.length; k += 1) {
      if (forward[k].type === 'match' && forward[k].unit >= next) provisional.push(forward[k].unit);
    }
    return { commits, pointer: next, provisional, repeats, newMatches };
  }

  // Counts heard words that matched units at or after the pointer.
  function forwardMatches(result, pointer) {
    return (result.ops || []).filter((op) => op.type === 'match' && op.unit >= pointer).length;
  }

  const api = {
    normalize,
    normalizeDagger,
    distance,
    closeEnough,
    pairWords,
    buildSurahUnits,
    align,
    interpret,
    forwardMatches,
    splitWords,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReciteCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
