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

  // -> {ok, accent, best, wrongIn:[input word idx], missing:[best word idx]}
  function check(input, answers) {
    const it = toks(input);
    const key = (t) => t.join(' ');
    for (const a of answers) if (key(toks(a)) === key(it)) return { ok: true, best: a };
    for (const a of answers) if (key(toks(a).map(plain)) === key(it.map(plain))) return { ok: true, accent: true, best: a };
    let best = answers[0], m = null, score = -Infinity;
    for (const a of answers) {
      const r = lcs(it, toks(a));
      const s = r.n * 2 - toks(a).length - it.length;
      if (s > score) { score = s; best = a; m = r; }
    }
    return {
      ok: false, best,
      wrongIn: it.map((_, i) => i).filter((i) => !m.inA.has(i)),
      missing: toks(best).map((_, i) => i).filter((i) => !m.inB.has(i)),
    };
  }

  const api = { norm, plain, words, toks, check };
  if (typeof module !== 'undefined') module.exports = api; else root.Check = api;
})(this);
