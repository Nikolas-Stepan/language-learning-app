// Answer checking, shared by the app (window.Check) and test.cjs (require).
(function (root) {
  const PUNCT = /[¿?¡!.,;:"'()…—–-]/g;
  const norm = (s) => s.toLowerCase().replace(PUNCT, '').trim();
  const plain = (s) => norm(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
  // words() keeps original spelling for display; toks() is the comparable form. Same length, same order.
  const words = (s) => s.split(/\s+/).filter((w) => norm(w));
  const toks = (s) => words(s).map(norm);

  // Longest common subsequence over accent-free tokens -> which tokens matched on each side.
  function lcs(a, b) {
    const A = a.map(plain), B = b.map(plain);
    const dp = Array.from({ length: A.length + 1 }, () => new Array(B.length + 1).fill(0));
    for (let i = A.length - 1; i >= 0; i--)
      for (let j = B.length - 1; j >= 0; j--)
        dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const inA = new Set(), inB = new Set();
    for (let i = 0, j = 0; i < A.length && j < B.length;) {
      if (A[i] === B[j]) { inA.add(i++); inB.add(j++); }
      else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
    return { n: dp[0][0], inA, inB };
  }

  // Edit distance (insert / delete / replace / swap two neighbours = 1).
  function lev(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j), prev2 = null;
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }
  // A typo = close spelling of the right word. A real word of hers (pequeña vs pequeño) is a mistake, not a typo.
  function isTypo(typed, correct, known) {
    const t = plain(typed), c = plain(correct);
    if (t === c || (known && known.has(t))) return false;
    return lev(t, c) <= (c.length >= 8 ? 2 : c.length >= 4 ? 1 : 0);
  }

  // Her notes use "por" for a length of time (por dos noches); "para dos noches" is just as normal.
  const SPAN = /(^|\s)por (un|una|dos|tres|cuatro|cinco|seis|siete|ocho|diez) (noches?|semanas?|días?|mes|meses|años?)(?![\wáéíóúñ])/gi;
  const withPara = (answers) => [...new Set([...answers, ...answers.map((a) => a.replace(SPAN, (m, sp, n, u) => `${sp}${sp ? 'para' : 'Para'} ${n} ${u}`))])];

  // -> {ok, accent, typos:[{typed, correct}], best, wrongIn:[input word idx], missing:[best word idx]}
  // known: optional Set of plain() words she has learned, so wrong-but-real words are never "typos".
  function check(input, answers, known) {
    answers = withPara(answers);
    const it = toks(input), iw = words(input);
    const key = (t) => t.join(' ');
    for (const a of answers) if (key(toks(a)) === key(it)) return { ok: true, best: a, typos: [] };
    for (const a of answers) if (key(toks(a).map(plain)) === key(it.map(plain))) return { ok: true, accent: true, best: a, typos: [] };
    for (const a of answers) { // same words, small spelling slips -> still correct, with corrections shown
      const at = toks(a), aw = words(a);
      if (at.length !== it.length) continue;
      const typos = [];
      if (at.every((t, i) => plain(t) === plain(it[i]) || (isTypo(it[i], t, known) && typos.push({ typed: iw[i], correct: aw[i].replace(PUNCT, '') }))))
        return { ok: true, typo: true, best: a, typos };
    }
    let best = answers[0], m = null, score = -Infinity;
    for (const a of answers) {
      const r = lcs(it, toks(a));
      const s = r.n * 2 - toks(a).length - it.length;
      if (s > score) { score = s; best = a; m = r; }
    }
    const wrongIn = it.map((_, i) => i).filter((i) => !m.inA.has(i));
    const missing = toks(best).map((_, i) => i).filter((i) => !m.inB.has(i));
    const bw = words(best), bt = toks(best);
    const typos = wrongIn.flatMap((i) => { const j = missing.find((j) => isTypo(it[i], bt[j], known)); return j === undefined ? [] : [{ typed: iw[i], correct: bw[j].replace(PUNCT, '') }]; });
    return { ok: false, best, wrongIn, missing, typos };
  }

  // Live feedback for one typed word: ok (in the answer), typo (close to an answer word), wrong.
  function status(word, answers, known) {
    const p = plain(word);
    const ans = answers.flatMap(toks);
    if (ans.some((t) => plain(t) === p)) return 'ok';
    const near = ans.find((t) => isTypo(word, t, known));
    return near ? { typo: near } : 'wrong';
  }

  const api = { norm, plain, words, toks, check, status, lev };
  if (typeof module !== 'undefined') module.exports = api; else root.Check = api;
})(this);
