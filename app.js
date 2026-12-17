'use strict';
const { lessons: LESSONS, dialogues: DIALOGUES, names: NAMES } = DATA;
const $app = document.getElementById('app');
const PRAISE = ['Great job!', 'Nice one!', 'Perfect!', 'Spot on!', 'You got it!']; // English: Spanish praise would use words outside her notes
const GOAL = 50; // daily XP goal
const DAYS = [0, 1, 2, 4, 8, 16, 32]; // flashcard Leitner box -> days until next review

// ---------- saved progress (localStorage, on her phone only) ----------
const KEY = 'espanol-v1';
const DEFAULTS = { xp: 0, streak: 0, last: null, day: null, dayXp: 0, cards: {}, done: {}, dir: 'es', mode: 'choose', deck: 'all', ex: 'mix' };
const S = { ...DEFAULTS };
try { // a corrupt save must never brick the app: keep only known keys of the right type
  const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  if (saved.hard === true) saved.mode = 'build'; // v1 had a hard-mode checkbox
  for (const [k, v] of Object.entries(saved))
    if (k in DEFAULTS && v != null && (DEFAULTS[k] === null || typeof v === typeof DEFAULTS[k])) S[k] = v;
} catch { /* start fresh */ }
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const dayStr = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA');
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayStr(d); }; // DST-safe
function addXp(n) {
  const t = dayStr();
  if (S.day !== t) { S.day = t; S.dayXp = 0; }
  if (n > 0 && S.last !== t) { S.streak = S.last === yesterday() ? S.streak + 1 : 1; S.last = t; }
  S.xp += n; S.dayXp += n; save();
}
const streakNow = () => (S.last === dayStr() || S.last === yesterday() ? S.streak : 0);
const dayXp = () => (S.day === dayStr() ? S.dayXp : 0);

// ---------- helpers ----------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k.nodeType ? k : String(k));
  return el;
}
// Use instead of el.replaceChildren: that one prints null and arrays as text on screen.
const fill = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[(Math.random() * a.length) | 0];
const WORDS = LESSONS.flatMap((l) => l.words.map(([es, en, note]) => ({ es, en, note, lesson: l, key: l.id + '|' + es })));
// Easy extra words used in the longer sentences and conversations. Always tappable, marked ✨.
const EXTRA = (DATA.extra || []).map(([es, en]) => ({ es, en, isNew: true, t: Check.toks(es) }));
const NOTE_TOKENS = new Set([...WORDS.map((w) => w.es), ...LESSONS.flatMap((l) => l.forms), ...NAMES].flatMap(Check.toks));
const NEW_TOKENS = new Set(EXTRA.flatMap((e) => e.t).filter((t) => !NOTE_TOKENS.has(t)));
const longOf = (ls) => ls.flatMap((l) => (l.long || []).map(([es, en, ...alts]) => ({ es, en, alts, long: true })));
// every word form she has learned (for telling typos from wrong words)
const KNOWN = new Set([...WORDS.flatMap((w) => w.es.split(' / ').flatMap(Check.toks)), ...LESSONS.flatMap((l) => l.forms), ...NAMES, ...NEW_TOKENS].map(Check.plain));
const sentencesOf = (ls) => ls.flatMap((l) => l.sentences.map(([es, en, ...alts]) => ({ es, en, alts })));
// distinct Spanish AND English, so multiple-choice never has two right answers
function distinct(ws) {
  const seen = new Set();
  return ws.filter((w) => !seen.has('s' + w.es) && !seen.has('e' + w.en) && seen.add('s' + w.es).add('e' + w.en));
}

// ---------- speech ----------
// iPhone quirks: the silent switch mutes web audio unless the page asks for "playback";
// voices can load late; cancel() straight before speak() can swallow the new line; Safari can
// drop an utterance that gets garbage-collected; speech can stay paused after backgrounding.
const hasTTS = 'speechSynthesis' in window;
let voice = null, current = null;
function loadVoice() {
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => v.lang.replace('_', '-') === 'es-ES') || vs.find((v) => /^es/i.test(v.lang)) || null;
}
if (hasTTS) {
  loadVoice();
  speechSynthesis.addEventListener?.('voiceschanged', loadVoice);
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older iOS */ }
}
function say(text, slow) {
  if (!hasTTS) return;
  if (!voice) loadVoice();
  const u = new SpeechSynthesisUtterance(text.replace(/\.\.\./g, ''));
  u.lang = voice?.lang || 'es-ES'; if (voice) u.voice = voice; u.rate = slow ? 0.6 : 0.9;
  u.onerror = (e) => { if (!['interrupted', 'canceled'].includes(e.error)) toast('🔇 No sound? Turn off silent mode and turn the volume up.'); };
  current = u;
  speechSynthesis.resume();
  if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); setTimeout(() => speechSynthesis.speak(u), 80); }
  else speechSynthesis.speak(u);
}
function toast(msg) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 4000);
}
const speakBtn = (text, cls = '') => h('button', { class: 'speak ' + cls, 'aria-label': 'Listen', onclick: (e) => { e.stopPropagation(); say(text); } }, '🔊');

// ---------- tap a Spanish word -> its meaning from her notes ----------
// Accents matter here (esta ≠ está). The longest headword that fits the sentence around the
// tapped word wins, so "mañana" in "de la mañana" means "in the morning", not "tomorrow".
const ENTRIES = [...WORDS.flatMap((w) => w.es.split(' / ').map((v) => ({ w, t: Check.toks(v) }))), ...EXTRA.map((e) => ({ w: e, t: e.t }))].filter((e) => e.t.length);
// "después de" also matches "después del", "se va a" also "se va al"
for (const e of [...ENTRIES]) { const c = { a: 'al', de: 'del' }[e.t.at(-1)]; if (c && e.t.length > 1) ENTRIES.push({ w: e.w, t: [...e.t.slice(0, -1), c] }); }
// one word on its own: headwords without their article (el café -> café), else the shortest phrase containing it
const SINGLE = new Map(), ANY = new Map();
for (const e of ENTRIES) {
  const t = e.t.length === 2 && /^(el|la|los|las|un|una)$/.test(e.t[0]) ? e.t.slice(1) : e.t;
  if (t.length === 1 && !SINGLE.has(t[0])) SINGLE.set(t[0], e.w);
  for (const x of e.t) if (!ANY.has(x) || e.t.length < ANY.get(x).t.length) ANY.set(x, e);
}
function lookup(sentenceWords, i) {
  const S = sentenceWords.map(Check.norm);
  let best = null;
  for (const e of ENTRIES) for (let o = 0; o < e.t.length; o++)
    if (e.t[o] === S[i] && e.t.every((t, k) => S[i - o + k] === t) && (!best || e.t.length > best.t.length)) best = e;
  if (best) return best.w;
  const k = S[i]; // plural / feminine forms: noches, pequeñas, deliciosa
  for (const c of [k, k + 's', k.replace(/s$/, ''), k.replace(/es$/, ''), k.replace(/a$/, 'o'), k.replace(/as$/, 'o'), k.replace(/os$/, 'o')])
    if (SINGLE.has(c)) return SINGLE.get(c);
  return (ANY.get(k) || ANY.get(k.replace(/s$/, '')))?.w || null;
}
let popEl = null;
const hidePop = () => { popEl?.remove(); popEl = null; };
document.addEventListener('pointerdown', hidePop, true);
document.addEventListener('scroll', hidePop, true);
function showPop(el, text) {
  hidePop();
  const r = el.getBoundingClientRect();
  popEl = h('div', { class: 'pop' }, text);
  document.body.append(popEl);
  const w = popEl.offsetWidth, ht = popEl.offsetHeight;
  popEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  popEl.style.top = (r.top - ht - 8 < 8 ? r.bottom + 8 : r.top - ht - 8) + 'px';
}
function esText(s) {
  const ws = s.split(' ');
  return h('span', {}, ws.map((w, i) => [i ? ' ' : null, h('span', {
    class: NEW_TOKENS.has(Check.norm(w)) ? 'tap new' : 'tap',
    onclick: (e) => {
      const g = lookup(ws, i);
      say(w);
      showPop(e.currentTarget, g ? `${NEW_TOKENS.has(Check.norm(w)) ? '✨ new word: ' : ''}${g.es} — ${g.en}` : NAMES.some((n) => Check.plain(n) === Check.plain(w)) ? 'a name' : '—');
    },
  }, w)]));
}

// ---------- layout ----------
let tab = 'learn';
// Ignore taps for a moment after the screen changes, so a double tap on "Continue"
// can't land on the next screen's buttons (hint, or an answer she hasn't read yet).
function guardTaps(el) { el.style.pointerEvents = 'none'; setTimeout(() => { el.style.pointerEvents = ''; }, 350); }
function show(...kids) { hidePop(); fill($app, ...kids); window.scrollTo(0, 0); guardTaps($app); }
function home(t = tab) {
  tab = t;
  if (hasTTS) speechSynthesis.cancel();
  show(
    h('div', { class: 'top' }, h('div', { class: 'brand' }, '¡Español!'),
      h('div', { class: 'stats' }, h('span', { class: 'fire' }, '🔥 ' + streakNow()), h('span', { class: 'xp' }, '⭐ ' + S.xp))),
    h('div', { class: 'scroll' }, { learn: learnView, cards: cardsView, talk: talkView }[t]()),
    h('nav', { class: 'tabs' }, [['learn', '🎯', 'Learn'], ['cards', '🃏', 'Cards'], ['talk', '💬', 'Talk']].map(([id, ico, label]) =>
      h('button', { class: tab === id ? 'on' : '', onclick: () => home(id) }, h('span', {}, ico), label))));
}
const topBar = (onClose, bar, extra) => h('div', { class: 'sesstop' }, h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: onClose }, '✕'), h('div', { class: 'bar' }, bar), extra);
const doneScreen = (icon, title, stats, back) => show(h('div', { class: 'done' }, h('div', { class: 'trophy' }, icon), h('h1', {}, title),
  h('div', { class: 'tiles' }, stats.map((s) => h('div', {}, s))), h('button', { class: 'btn primary wide', onclick: back }, 'Continue')));

// ---------- Learn tab ----------
const EX_TYPES = [['mix', '🎲 A mix of everything'], ['mc', '🔤 Pick the meaning'], ['order', '🧩 Put the words in order'],
  ['listen', '👂 Listen and build'], ['type', '⌨️ Write the translation'], ['match', '🔗 Match the pairs']];
function learnView() {
  const x = dayXp();
  return [
    h('div', { class: 'goal' },
      h('div', { class: 'row' }, h('b', { class: 'grow' }, x >= GOAL ? 'Daily goal done! 🎉' : 'Daily goal'), h('small', {}, `${Math.min(x, GOAL)} / ${GOAL} XP`)),
      h('div', { class: 'bar', style: 'margin-top:8px' }, h('i', { style: `width:${Math.min(100, (x / GOAL) * 100)}%` }))),
    h('label', { class: 'card pick' }, h('b', {}, 'Exercises'),
      h('select', { onchange: (e) => { S.ex = e.target.value; save(); } },
        EX_TYPES.filter(([id]) => id !== 'listen' || hasTTS).map(([id, label]) => h('option', { value: id, selected: S.ex === id }, label)))),
    h('button', { class: 'btn gold mix', onclick: () => startLesson(LESSONS, 'mix') },
      h('span', { class: 'ico' }, '🎲'), h('span', {}, 'Mixed practice', h('br'), h('small', { style: 'color:#fff' }, 'All your words'))),
    LESSONS.map((l) => {
      const n = S.done[l.id] || 0;
      return h('div', { class: 'card lesson' }, h('div', { class: 'ico' }, l.icon),
        h('div', { class: 'grow' }, h('b', {}, l.title), h('small', {}, `${l.words.length} words `, h('span', { class: 'stars' }, '★'.repeat(Math.min(3, n)) + '☆'.repeat(Math.max(0, 3 - n))))),
        h('button', { class: 'btn small', 'aria-label': 'Words', onclick: () => wordList(l) }, '📖'),
        h('button', { class: 'btn small primary', onclick: () => startLesson([l], l.id) }, 'Start'));
    }),
  ];
}

function wordList(l) {
  show(
    h('div', { class: 'sesstop' }, h('button', { class: 'icon-btn', onclick: () => home() }, '←'), h('h2', { class: 'grow', style: 'margin:0' }, l.icon + ' ' + l.title)),
    h('div', { class: 'scroll' },
      h('div', { class: 'card wordlist' }, l.words.map(([es, en, note]) => h('div', { class: 'w' },
        h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', {}, es), h('div', {}, en)), speakBtn(es)),
        note ? h('div', { class: 'note' }, note) : null))),
      h('h2', {}, 'Sentences'),
      h('div', { class: 'card wordlist' }, [...l.sentences, ...(l.long || [])].map(([es, en]) => h('div', { class: 'w' },
        h('div', { class: 'row' }, h('div', { class: 'grow' }, esText(es), h('small', { style: 'display:block' }, en)), speakBtn(es)))))));
}

// ---------- exercise building ----------
function startLesson(ls, id) {
  const words = WORDS.filter((w) => ls.includes(w.lesson));
  const sents = shuffle(sentencesOf(ls));
  const multi = sents.filter((s) => Check.toks(s.es).length >= 3);
  const pool = multi.length >= 6 ? multi : sents;
  const longs = longOf(ls);
  const tpool = shuffle([...pool, ...longs]); // translation & word order also get the longer sentences
  let pi = 0, ti = 0;
  // one chosen exercise type, or the usual mix of 10
  const only = { mc: ['mc'], order: ['order', 'orderEn'], listen: ['listen'], type: ['type'], match: ['match'] }[S.ex];
  let plan;
  if (only && (S.ex !== 'listen' || hasTTS)) {
    const n = S.ex === 'match' ? 4 : S.ex === 'mc' ? 10 : Math.min(10, S.ex === 'listen' ? pool.length : tpool.length); // no repeats
    plan = Array.from({ length: n }, (_, i) => only[i % only.length]);
  } else {
    // no speech engine -> a listening exercise could only be guessed
    plan = shuffle(['mc', 'mc', 'order', 'order', 'order', 'orderEn', hasTTS ? 'listen' : 'order', 'type', 'type']);
    plan.splice(1 + ((Math.random() * 3) | 0), 0, 'match');
  }
  const exs = plan.map((type) => {
    if (type === 'mc') {
      const [w, ...rest] = distinct(shuffle(words));
      return { type, w, dir: Math.random() < 0.5 ? 'es' : 'en', options: shuffle([w, ...rest.slice(0, 3)]) };
    }
    if (type === 'match') return { type, pairs: distinct(shuffle(words)).slice(0, 5) };
    const s = type === 'listen' ? pool[pi++ % pool.length] : tpool[ti++ % tpool.length];
    return { type, s, pool: [...sents, ...longs] };
  });
  runSession(exs, () => { if (id !== 'mix') S.done[id] = (S.done[id] || 0) + 1; });
}

// Tile text for a sentence: no punctuation, first word lower-cased unless it's a name or "I".
const tileWords = (s) => s.split(/\s+/).map((w) => w.replace(/[¿?¡!.,…]/g, '')).filter(Boolean)
  .map((w, i) => (i === 0 && !NAMES.includes(w) && !/^I('|$)/.test(w) ? w[0].toLowerCase() + w.slice(1) : w));
// Accent-insensitive on purpose: "esta" must never be a decoy for "está" (the checker forgives accents).
function distractors(answer, others, n) {
  const have = new Set(tileWords(answer).map(Check.plain));
  return shuffle([...new Set(others.flatMap(tileWords).filter((t) => !have.has(Check.plain(t))))]).slice(0, n);
}

// Word-tile builder (Duolingo style). speak = read Spanish tiles aloud when tapped.
function tiles(answer, extras, ctx, speak) {
  const target = tileWords(answer);
  const line = h('div', { class: 'line' }), bank = h('div', { class: 'bank' });
  const chosen = [];
  const sync = () => {
    fill(line, ...chosen.map((b) => h('button', {
      class: 'tile' + (b.classList.contains('hinted') ? ' hinted' : ''),
      onclick: () => { chosen.splice(chosen.indexOf(b), 1); b.classList.remove('used', 'hinted'); sync(); },
    }, b.textContent)));
    ctx.ready(chosen.length > 0);
  };
  for (const t of shuffle([...target, ...extras])) {
    const b = h('button', { class: 'tile' }, t);
    b.onclick = () => { if (b.classList.contains('used')) return; b.classList.add('used'); chosen.push(b); if (speak) say(t); sync(); };
    bank.append(b);
  }
  return {
    el: h('div', {}, line, bank),
    value: () => chosen.map((b) => b.textContent).join(' '),
    hint() { // keep the correct beginning, drop the rest, place the next right tile
      let k = 0;
      while (k < chosen.length && k < target.length && chosen[k].textContent === target[k]) k++;
      chosen.splice(k).forEach((b) => b.classList.remove('used', 'hinted'));
      const b = [...bank.children].find((x) => !x.classList.contains('used') && x.textContent === target[k]);
      if (b) { b.classList.add('used', 'hinted'); chosen.push(b); }
      sync();
    },
    lock() { line.classList.add('locked'); bank.classList.add('locked'); },
  };
}

// For English -> Spanish exercises: the new words in the answer, tap a chip to see the Spanish.
function newWords(es) {
  const t = Check.toks(es);
  const found = EXTRA.filter((e) => t.some((_, i) => e.t.every((x, k) => t[i + k] === x)));
  if (!found.length) return null;
  return h('div', { class: 'newwords' }, h('small', {}, '✨ New words — tap to see the Spanish:'),
    found.map((e) => h('button', { class: 'nw', onclick: (ev) => { ev.currentTarget.textContent = `${e.en} = ${e.es}`; say(e.es); } }, e.en)));
}
const pair = (s) => [h('b', {}, s.es), h('small', { style: 'display:block' }, s.en)];
function diffView(r, input) {
  const mark = (s, bad, cls) => Check.words(s).map((w, i) => [i ? ' ' : null, h('span', { class: bad.includes(i) ? cls : '' }, w)]);
  return h('div', { class: 'diff' },
    h('div', {}, h('small', {}, 'You wrote: '), input.trim() ? mark(input, r.wrongIn, 'x') : h('i', {}, '(nothing)')),
    h('div', {}, h('small', {}, 'Correct: '), mark(r.best, r.missing, 'miss')));
}
const typoView = (typos) => h('div', { class: 'typos' }, h('small', {}, '✏️ Watch the spelling:'),
  typos.map((t) => h('div', {}, h('span', { class: 'x' }, t.typed), ' → ', h('b', { class: 'fix' }, t.correct))));
function result(r, s, input) {
  const shown = r.ok && s.alts.includes(r.best) ? { es: r.best, en: s.en } : s; // the answer she actually matched
  say(shown.es);
  if (r.ok) return { ok: true, accent: r.accent, typo: r.typo, detail: [r.typo ? typoView(r.typos) : r.accent ? h('small', {}, 'Correct spelling:') : null, pair(shown)] };
  return { ok: false, detail: input === undefined ? [h('small', {}, 'Correct answer:'), pair(s)]
    : [diffView(r, input), r.typos.length ? typoView(r.typos) : null, h('small', {}, s.en)] };
}

// Live spelling feedback under a text box: finished words turn green (right), orange (typo) or red.
function liveView(answers) {
  const el = h('div', { class: 'live' });
  return {
    el,
    update(text) {
      const ws = text.split(/\s+/), ended = /\s$/.test(text);
      const done = (ended ? ws : ws.slice(0, -1)).filter((w) => Check.norm(w));
      // judge words where they stand (not just "is it somewhere in the answer"), so a right word
      // in the wrong place — like a second "para" where "por" belongs — isn't shown as green
      const r = done.length ? Check.check(done.join(' '), answers, KNOWN) : null;
      const fix = new Map((r?.typos || []).map((t) => [t.typed, t.correct]));
      const chips = done.map((w, i) => {
        const typo = fix.get(w), bad = r && !r.ok && r.wrongIn.includes(i);
        const cls = typo ? 'typo' : bad ? 'bad' : 'ok';
        return h('span', { class: 'lw ' + cls }, w, typo ? h('small', {}, ' → ' + typo + '?') : null);
      });
      if (!ended && ws.at(-1)) chips.push(h('span', { class: 'lw' }, ws.at(-1)));
      fill(el, ...chips);
    },
  };
}

// Free-typing box: accent keys, hints (1st: words she needs, then: reveal the next word),
// and live spelling feedback. Shared by the translation exercise and Type-mode conversations.
function typeBox(target, answers, onReady, placeholder = 'Type it in Spanish…') {
  const ta = h('textarea', { class: 'answer', placeholder, autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', lang: 'es' });
  const live = liveView(answers);
  ta.oninput = () => { live.update(ta.value); onReady(ta.value.trim().length > 0); };
  const insert = (txt) => {
    const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a;
    ta.value = ta.value.slice(0, a) + txt + ta.value.slice(b);
    ta.selectionStart = ta.selectionEnd = a + txt.length; ta.oninput();
  };
  // preventDefault on pointerdown keeps focus (and the iPhone keyboard); the text goes in on click,
  // so starting a scroll on a key doesn't type anything
  const key = (label, fn, cls) => h('button', { class: cls, onpointerdown: (e) => e.preventDefault(), onclick: fn }, label);
  const acc = h('div', { class: 'accents' }, [...'áéíóúñ¿?'].map((c) => key(c, () => insert(c))));
  const bank = h('div', { class: 'wordbank' });
  const tw = Check.words(target);
  let level = 0;
  return {
    ta, el: h('div', {}, bank, ta, live.el, acc),
    value: () => ta.value,
    hint() {
      if (++level === 1) {
        fill(bank, h('small', { style: 'width:100%' }, 'Words you need (tap to add):'),
          ...shuffle(tileWords(target)).map((w) => key(w, () => insert((ta.value && !/\s$/.test(ta.value) ? ' ' : '') + w + ' '), 'tile')));
        return;
      } // keep her correct start, reveal the next word
      const typed = Check.toks(ta.value);
      let k = 0;
      while (k < typed.length && k < tw.length && Check.plain(typed[k]) === Check.plain(tw[k])) k++;
      ta.value = tw.slice(0, k + 1).join(' ') + (k + 1 < tw.length ? ' ' : '');
      ta.oninput();
    },
    lock() { ta.readOnly = true; for (const x of [bank, acc]) x.classList.add('locked'); },
  };
}

const R = {
  mc(ex, ctx) {
    let sel = null;
    const grid = h('div', { class: 'opts' });
    for (const o of ex.options) {
      const b = h('button', { class: 'opt' }, ex.dir === 'es' ? o.en : o.es);
      b._o = o;
      b.onclick = () => { sel = o; for (const x of grid.children) x.classList.toggle('sel', x === b); if (ex.dir === 'en') say(o.es); ctx.ready(true); };
      grid.append(b);
    }
    const q = ex.dir === 'es' ? ex.w.es : ex.w.en;
    if (ex.dir === 'es') say(q);
    return {
      title: ex.dir === 'es' ? 'What does this mean?' : 'Which is the Spanish?',
      el: h('div', {}, h('div', { class: 'prompt' }, ex.dir === 'es' ? speakBtn(q) : null, h('div', { class: 'bubble' }, ex.dir === 'es' ? esText(q) : q)), grid),
      lock: () => grid.classList.add('locked'),
      check() {
        for (const x of grid.children) { x.classList.toggle('right', x._o === ex.w); x.classList.toggle('wrong', x._o === sel && sel !== ex.w); }
        say(ex.w.es);
        return { ok: sel === ex.w, detail: [h('div', {}, h('b', {}, ex.w.es), ' = ', ex.w.en), ex.w.note ? h('div', { class: 'note' }, '📝 ' + ex.w.note) : null] };
      },
    };
  },
  order(ex, ctx) {
    const t = tiles(ex.s.es, distractors(ex.s.es, ex.pool.filter((o) => o !== ex.s).map((o) => o.es), 3), ctx, true);
    return {
      title: 'Put the Spanish in order', hint: t.hint, lock: t.lock,
      el: h('div', {}, h('div', { class: 'prompt' }, h('div', { class: 'bubble' }, ex.s.en)), newWords(ex.s.es), t.el),
      check: () => result(Check.check(t.value(), [ex.s.es, ...ex.s.alts]), ex.s),
    };
  },
  orderEn(ex, ctx) {
    say(ex.s.es);
    const t = tiles(ex.s.en, distractors(ex.s.en, ex.pool.filter((o) => o !== ex.s).map((o) => o.en), 3), ctx, false);
    return {
      title: 'What does this mean?', hint: t.hint, lock: t.lock,
      el: h('div', {}, h('div', { class: 'prompt' }, speakBtn(ex.s.es), h('div', { class: 'bubble' }, esText(ex.s.es))), t.el),
      check: () => result(Check.check(t.value(), [ex.s.en]), ex.s),
    };
  },
  listen(ex, ctx) {
    say(ex.s.es);
    const t = tiles(ex.s.es, distractors(ex.s.es, ex.pool.filter((o) => o !== ex.s).map((o) => o.es), 3), ctx, false);
    return {
      title: 'Tap what you hear', hint: t.hint, lock: t.lock,
      el: h('div', {}, h('div', { class: 'row', style: 'justify-content:center;align-items:flex-end' }, speakBtn(ex.s.es, 'big'),
        h('button', { class: 'speak', style: 'margin-bottom:20px', 'aria-label': 'Slowly', onclick: () => say(ex.s.es, true) }, '🐢')), t.el),
      check: () => result(Check.check(t.value(), [ex.s.es, ...ex.s.alts]), ex.s),
    };
  },
  type(ex, ctx) {
    const answers = [ex.s.es, ...ex.s.alts];
    const box = typeBox(ex.s.es, answers, ctx.ready);
    return {
      title: 'Write this in Spanish', hint: box.hint, lock: box.lock,
      el: h('div', {}, h('div', { class: 'prompt' }, h('div', { class: 'bubble' }, ex.s.en)), newWords(ex.s.es), box.el),
      check: () => { box.ta.blur(); return result(Check.check(box.value(), answers, KNOWN), ex.s, box.value()); },
    };
  },
  match(ex, ctx) {
    let selL = null, selR = null, mistakes = 0, left = ex.pairs.length;
    const L = h('div', { class: 'col' }), Rc = h('div', { class: 'col' });
    const mk = (w, side) => {
      const b = h('button', { class: 'opt' }, side === 'L' ? w.es : w.en);
      b._w = w;
      b.onclick = () => {
        if (side === 'L') { selL = b; say(w.es); } else selR = b;
        for (const x of [...L.children, ...Rc.children]) x.classList.toggle('sel', x === selL || x === selR);
        if (!selL || !selR) return;
        const [a, c] = [selL, selR];
        selL = selR = null;
        a.classList.remove('sel'); c.classList.remove('sel');
        if (a._w === c._w) {
          a.classList.add('gone'); c.classList.add('gone');
          if (--left === 0) setTimeout(() => ctx.done({ ok: true, detail: mistakes ? `${mistakes} mismatch${mistakes > 1 ? 'es' : ''} — keep practising these!` : 'Perfect match!' }), 300);
        } else {
          mistakes++;
          for (const x of [a, c]) { x.classList.add('wrong', 'shake'); setTimeout(() => x.classList.remove('wrong', 'shake'), 450); }
        }
      };
      return b;
    };
    ex.pairs.forEach((w) => L.append(mk(w, 'L')));
    shuffle(ex.pairs).forEach((w) => Rc.append(mk(w, 'R')));
    return { title: 'Match the pairs', el: h('div', { class: 'match' }, L, Rc), noCheck: true };
  },
};

function runSession(queue, onFinish) {
  const total = queue.length, retried = new Set();
  let done = 0, firstTry = 0, xp = 0;
  const quit = () => confirm('Quit this lesson? Progress in it will be lost.') && home();
  next();
  function next() {
    if (!queue.length) return finish();
    const ex = queue.shift();
    let hints = 0, answered = false;
    const bar = h('i', { style: `width:${(done / total) * 100}%` });
    const checkBtn = h('button', { class: 'btn primary', disabled: true }, 'Check');
    const r = R[ex.type](ex, { ready: (v) => { checkBtn.disabled = !v; }, done: (res) => feedback(res) });
    const foot = h('div', { class: 'foot' },
      r.hint ? h('button', { class: 'btn', 'aria-label': 'Hint', onclick: () => { hints++; r.hint(); } }, '💡 Hint') : null,
      r.noCheck ? null : checkBtn);
    checkBtn.onclick = () => feedback(r.check());
    show(h('div', { class: 'session' }, topBar(quit, bar), h('div', { class: 'ex' }, h('h2', {}, r.title), r.el), foot));

    function feedback(res) {
      if (answered) return;
      answered = true;
      r.lock?.();
      const again = retried.has(ex);
      if (res.ok) { done++; if (!again) firstTry++; xp += again ? 3 : hints ? 5 : 10; }
      else if (again) done++;
      else { retried.add(ex); queue.push(ex); } // missed ones come back at the end
      bar.style.width = (done / total) * 100 + '%';
      const msg = res.ok ? (res.typo ? 'Correct — just a small typo!' : res.accent ? 'Correct — mind the accents!' : pick(PRAISE)) : 'Not quite';
      fill(foot, h('div', { class: 'fb ' + (res.ok ? 'good' : 'bad') },
        h('b', {}, (res.ok ? '✅ ' : '❌ ') + msg),
        res.detail ? h('div', { class: 'detail' }, res.detail) : null,
        !res.ok && !again ? h('div', { class: 'detail' }, h('small', {}, 'This one comes back at the end.')) : null,
        h('button', { class: 'btn ' + (res.ok ? 'good' : 'danger'), onclick: next }, 'Continue')));
    }
  }
  function finish() {
    const bonus = firstTry === total ? 10 : 0;
    onFinish();
    addXp(xp + bonus);
    const acc = Math.round((firstTry / total) * 100);
    doneScreen(acc === 100 ? '🏆' : acc >= 70 ? '🎉' : '💪', acc === 100 ? 'Perfect lesson!' : 'Lesson complete!',
      [`⭐ +${xp + bonus} XP`, `🎯 ${acc}%`, `🔥 ${streakNow()}`], () => home('learn'));
  }
}

// ---------- Cards tab ----------
function exampleFor(w) {
  const forms = w.es.split(' / ').map((v) => Check.plain(v.replace(/^(el|la|los|las|un|una)\s/i, '')));
  return sentencesOf([w.lesson]).find((s) => { const t = ` ${Check.toks(s.es).map(Check.plain).join(' ')} `; return forms.some((f) => t.includes(` ${f} `)); });
}
function cardsView() {
  if (S.deck !== 'all' && !LESSONS.some((l) => l.id === S.deck)) S.deck = 'all';
  const ls = S.deck === 'all' ? LESSONS : LESSONS.filter((l) => l.id === S.deck);
  const ws = WORDS.filter((w) => ls.includes(w.lesson));
  const due = ws.filter((w) => (S.cards[w.key]?.due ?? 0) <= Date.now());
  const known = ws.filter((w) => (S.cards[w.key]?.box || 0) >= 3).length;
  const chip = (on, label, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), onclick: () => { fn(); save(); home('cards'); } }, label);
  return [
    h('h1', {}, 'Flashcards'),
    h('p', { class: 'muted' }, 'Tap the card to flip it. Words you know come back less often.'),
    h('label', { class: 'card pick' }, h('b', {}, 'Deck'),
      h('select', { onchange: (e) => { S.deck = e.target.value; save(); home('cards'); } },
        [['all', '📚 All words'], ...LESSONS.map((l) => [l.id, `${l.icon} ${l.title}`])].map(([id, label]) =>
          h('option', { value: id, selected: S.deck === id }, label)))),
    h('div', { class: 'card toggle' }, h('b', {}, 'Show first'),
      h('div', { class: 'row' }, chip(S.dir === 'es', '🇪🇸 Spanish', () => { S.dir = 'es'; }), chip(S.dir === 'en', '🇬🇧 English', () => { S.dir = 'en'; }))),
    h('div', { class: 'card' }, h('b', {}, `${due.length} cards due`), h('small', { style: 'display:block' }, `${known} of ${ws.length} words known well`)),
    h('button', { class: 'btn primary wide', onclick: () => runCards(shuffle(due.length ? due : ws).slice(0, 20)) },
      due.length ? `Study ${Math.min(20, due.length)} cards` : 'All caught up — review anyway'),
  ];
}
function runCards(deck) {
  const total = deck.length;
  let seen = 0, xp = 0;
  next();
  function next() {
    if (!deck.length) { addXp(xp); return doneScreen('🃏', 'Deck done!', [`⭐ +${xp} XP`, `${total} cards`], () => home('cards')); }
    const w = deck.shift(), esFirst = S.dir === 'es', ex = exampleFor(w);
    const es = [h('div', { class: 'big' }, w.es), speakBtn(w.es)], en = [h('div', { class: 'big' }, w.en)];
    const card = h('div', { class: 'flash' }, h('div', { class: 'inner' },
      h('div', { class: 'face' }, esFirst ? es : en, h('small', {}, 'tap to flip')),
      h('div', { class: 'face back' }, esFirst ? en : es,
        ex ? h('div', { class: 'ex-s' }, ex.es, h('br'), ex.en) : null,
        w.note ? h('div', { class: 'note' }, '📝 ' + w.note) : null)));
    const btns = h('div', { class: 'foot', style: 'visibility:hidden' },
      h('button', { class: 'btn danger', onclick: () => grade(false) }, '🔁 Again'),
      h('button', { class: 'btn good', onclick: () => grade(true) }, '✅ Got it'));
    card.onclick = () => { card.classList.toggle('flipped'); btns.style.visibility = 'visible'; if (!esFirst && card.classList.contains('flipped')) say(w.es); };
    if (esFirst) say(w.es);
    show(h('div', { class: 'session' }, topBar(() => { addXp(xp); home('cards'); }, h('i', { style: `width:${(seen / total) * 100}%` }), h('small', {}, `${seen}/${total}`)), card, btns));
    function grade(ok) {
      const c = S.cards[w.key] || { box: 0 };
      if (!ok) c.box = 0;
      else if ((c.due ?? 0) <= Date.now()) c.box = Math.min(c.box + 1, DAYS.length - 1);
      else return seen++, xp += 1, next(); // not due yet: practice only, schedule unchanged
      c.due = Date.now() + DAYS[c.box] * 864e5;
      S.cards[w.key] = c; save();
      if (ok) { seen++; xp += 2; } else deck.splice(Math.min(3, deck.length), 0, w); // see it again soon
      next();
    }
  }
}

// ---------- Talk tab ----------
function talkView() {
  const done = DIALOGUES.filter((d) => S.done['d:' + d.id]), fresh = DIALOGUES.filter((d) => !S.done['d:' + d.id]);
  const easy = fresh.filter((d) => d.easy), more = fresh.filter((d) => !d.easy);
  return [
    h('h1', {}, 'Conversations'),
    h('p', { class: 'muted' }, 'Real situations with your words. Tap any Spanish word to see what it means. ✨ marks a new word.'),
    h('div', { class: 'card' }, h('b', {}, 'How do you reply?'),
      h('div', { class: 'seg' }, [['choose', '👆 Pick'], ['build', '🧩 Build'], ['type', '⌨️ Type']].map(([m, label]) =>
        h('button', { class: 'chip' + (S.mode === m ? ' on' : ''), onclick: () => { S.mode = m; save(); home('talk'); } }, label))),
      h('small', {}, { choose: 'Pick the right reply.', build: 'Build your replies word by word.', type: 'Chat for real: type every reply yourself.' }[S.mode])),
    // finished conversations move into the Completed folder; the main list keeps only new ones
    done.length > 0 && h('details', { class: 'card folder', open: S.doneOpen, ontoggle: (e) => { S.doneOpen = e.target.open; save(); } },
      h('summary', {}, h('b', { class: 'grow' }, `✅ Completed (${done.length})`), h('small', {}, 'tap to open')),
      done.map((d) => dlgRow(d, 'Replay', ''))),
    // easy ones use only words from her notes, so they come first
    easy.length > 0 && [h('h2', {}, `⭐ Easy: only your words (${easy.length})`), easy.map((d) => dlgRow(d, 'Start', 'primary'))],
    more.length > 0 && [h('h2', {}, `More conversations (${more.length})`),
      h('p', { class: 'muted' }, 'These use some new words ✨. Tap a word to see what it means.'), more.map((d) => dlgRow(d, 'Start', 'primary'))],
    !fresh.length && [h('h2', {}, 'All done! 🎉'), h('p', { class: 'muted' }, 'You have finished every conversation. Open Completed to play them again.')],
  ];
}
const dlgRow = (d, label, cls) => h('div', { class: 'card lesson' }, h('div', { class: 'ico' }, d.icon),
  h('div', { class: 'grow' }, h('b', {}, d.title), h('small', {}, d.blurb)),
  h('button', { class: 'btn small ' + cls, onclick: () => runDialogue(d) }, label));
function runDialogue(d) {
  let i = 0, xp = 0, right = 0, asked = 0, who = 'Them';
  const chat = h('div', { class: 'chat' }), act = h('div', { class: 'act' }), bar = h('i', { style: 'width:0' });
  show(h('div', { class: 'session' }, topBar(() => home('talk'), bar, h('span', {}, d.icon)), chat, act));
  step();

  function bubble(es, en, who) {
    const enEl = en ? h('span', { class: 'en', style: 'display:none' }, en) : null;
    const m = h('div', { class: 'msg ' + (who ? 'them' : 'me') }, who ? h('span', { class: 'who' }, who) : null, esText(es), enEl,
      h('div', { class: 'tools' }, h('button', { class: 'btn small', onclick: () => say(es) }, '🔊'),
        enEl ? h('button', { class: 'btn small', onclick: () => { enEl.style.display = enEl.style.display === 'none' ? '' : 'none'; } }, 'EN') : null));
    chat.append(m);
    m.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }
  function feedback(ok, extra, title) {
    act.append(h('div', { class: 'foot' }, h('div', { class: 'fb ' + (ok ? 'good' : 'bad') },
      h('b', {}, ok ? '✅ ' + (title || pick(PRAISE)) : '❌ Not quite'), extra ? h('div', { class: 'detail' }, extra) : null,
      h('button', { class: 'btn ' + (ok ? 'good' : 'danger'), onclick: step }, 'Continue'))));
  }
  function step() {
    bar.style.width = (i / d.steps.length) * 100 + '%';
    if (i >= d.steps.length) return end();
    const s = d.steps[i++];
    if (s.t === 'npc') {
      who = s.who;
      bubble(s.es, s.en, s.who); say(s.es);
      return fill(act, h('button', { class: 'btn primary wide', onclick: step }, 'Continue'));
    }
    asked++;
    if (s.t === 'quiz') return choose('❓ ' + s.q, s.options.map((o, k) => ({ label: o, ok: k === s.a })), null);
    if (S.mode === 'type') return type(s);
    if (S.mode === 'build') return build(s);
    choose('🗣️ ' + s.en, [{ label: s.es, ok: true }, ...s.wrong.map((w) => ({ label: w, ok: false }))], s);
  }
  function choose(ask, opts, s) {
    const grid = h('div', { class: 'opts' });
    for (const o of shuffle(opts)) {
      const b = h('button', { class: 'opt' }, o.label);
      b._ok = o.ok;
      b.onclick = () => {
        grid.classList.add('locked');
        for (const x of grid.children) if (x._ok) x.classList.add('right');
        if (o.ok) { right++; xp += 10; } else b.classList.add('wrong');
        if (s) { bubble(s.es, null, null); say(s.es); }
        feedback(o.ok, o.ok ? null : 'The green one is right.');
      };
      grid.append(b);
    }
    fill(act, h('div', { class: 'ask' }, ask), grid);
  }
  function build(s) {
    const checkBtn = h('button', { class: 'btn primary', disabled: true }, 'Check');
    const t = tiles(s.es, distractors(s.es, s.wrong, 3), { ready: (v) => { checkBtn.disabled = !v; } }, true);
    const foot = h('div', { class: 'foot' }, h('button', { class: 'btn', onclick: t.hint }, '💡'), checkBtn);
    checkBtn.onclick = () => {
      t.lock(); foot.remove();
      const r = Check.check(t.value(), [s.es, ...(s.alt || [])]);
      if (r.ok) { right++; xp += 15; }
      bubble(s.es, null, null); say(s.es);
      feedback(r.ok, r.ok ? null : [h('small', {}, 'Correct: '), h('b', {}, s.es)]);
    };
    fill(act, h('div', { class: 'ask' }, '🗣️ ' + s.en), newWords(s.es), t.el, foot);
  }
  // Type mode: she writes the whole reply. Wrong -> the other person says "¿Perdón?" and she tries again.
  function type(s, tries = 0) {
    const answers = [s.es, ...(s.alt || [])];
    let hinted = false;
    const send = h('button', { class: 'btn primary', disabled: true }, 'Send ➤');
    const box = typeBox(s.es, answers, (v) => { send.disabled = !v; }, 'Escribe…');
    const foot = h('div', { class: 'foot' }, h('button', { class: 'btn', 'aria-label': 'Hint', onclick: () => { hinted = true; box.hint(); } }, '💡'), send);
    send.onclick = () => {
      const typed = box.value(), r = Check.check(typed, answers, KNOWN);
      box.ta.blur(); act.replaceChildren();
      if (r.ok) {
        right++; xp += tries || hinted ? 10 : 20;
        bubble(r.best, null, null); say(r.best);
        const note = r.typo ? typoView(r.typos) : r.accent ? [h('small', {}, 'Mind the accents: '), h('b', {}, r.best)] : null;
        return feedback(true, note, r.typo ? 'Got it — tiny typo!' : null);
      }
      chat.append(h('div', { class: 'msg me wrongmsg' }, typed)); // her attempt, struck through
      if (tries === 0) {
        bubble('¿Perdón?', 'Sorry?', who);
        fill(act, h('div', { class: 'fb bad' }, h('b', {}, '🤔 They didn\'t get that'), h('div', { class: 'detail' }, diffView(r, typed),
          r.typos.length ? typoView(r.typos) : null),
          h('button', { class: 'btn danger', onclick: () => type(s, 1) }, 'Try again')));
        return;
      }
      bubble(s.es, null, null); say(s.es);
      feedback(false, [diffView(r, typed), r.typos.length ? typoView(r.typos) : null]);
    };
    fill(act, h('div', { class: 'ask' }, '🗣️ ' + s.en), newWords(s.es), box.el, foot);
    box.ta.focus();
  }
  function end() {
    addXp(xp);
    S.done['d:' + d.id] = 1; save();
    const acc = asked ? Math.round((right / asked) * 100) : 100;
    fill(act, h('div', { class: 'done', style: 'flex:none' },
      h('h2', {}, `Conversation complete! ${acc === 100 ? '🏆' : '🎉'}`),
      h('div', { class: 'tiles', style: 'margin:4px 0 12px' }, h('div', {}, `⭐ +${xp} XP`), h('div', {}, `🎯 ${acc}%`)),
      h('p', { class: 'muted', style: 'margin:0 0 12px' }, 'Saved in ✅ Completed on the Talk page, so you can play it again any time.'),
      h('button', { class: 'btn primary wide', onclick: () => home('talk') }, 'Done'),
      h('button', { class: 'btn wide', style: 'margin-top:10px', onclick: () => runDialogue(d) }, 'Play again')));
  }
}

home();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // a new version took over: reload into it, but never in the middle of an exercise
  const hadSW = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW && !document.querySelector('.session')) location.reload(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
}
