// node test.cjs — guards the "only her words" rule and the answer checker.
const assert = require('assert');
const DATA = require('./data.js');
const { toks, plain, check, status } = require('./check.js');

// Allowed = every word of every headword + listed forms + names + digits.
const allowed = new Set();
const add = (s) => toks(s).forEach((t) => allowed.add(plain(t)));
for (const l of DATA.lessons) {
  l.words.forEach(([es]) => es.split(' / ').forEach(add));
  l.forms.forEach(add);
}
DATA.names.forEach(add);
// Easy new words: allowed only because each one has a translation she can tap.
for (const e of DATA.extra) { assert(e.length === 2 && e[0] && e[1], 'extra word needs a translation: ' + e); add(e[0]); }
assert.strictEqual(new Set(DATA.extra.map((e) => e[0])).size, DATA.extra.length, 'duplicate extra word');

const used = [];
for (const l of DATA.lessons) for (const [es, , ...alts] of [...l.sentences, ...(l.long || [])]) used.push([l.id, es], ...alts.map((a) => [l.id, a]));
for (const d of DATA.dialogues) for (const s of d.steps) {
  if (s.es) used.push([d.id, s.es]);
  for (const x of [...(s.alt || []), ...(s.wrong || [])]) used.push([d.id, x]);
}
const unknown = [];
for (const [where, s] of used) for (const t of toks(s)) if (!/^\d+$/.test(t) && !allowed.has(plain(t))) unknown.push(`${where}: "${t}" in "${s}"`);
assert.deepStrictEqual(unknown, [], 'Words not in her notes:\n' + unknown.join('\n'));

// Lesson sentences use only her own words (no `extra`); long ones only words learned up to their lesson.
const learned = new Set(DATA.names.flatMap(toks).map(plain)), notLearned = [];
for (const l of DATA.lessons) {
  l.words.forEach(([es]) => es.split(' / ').flatMap(toks).forEach((t) => learned.add(plain(t))));
  l.forms.flatMap(toks).forEach((t) => learned.add(plain(t)));
  for (const [es, , ...alts] of l.long || []) for (const x of [es, ...alts])
    for (const t of toks(x)) if (!/^\d+$/.test(t) && !learned.has(plain(t))) notLearned.push(`${l.id}: "${t}" in "${x}"`);
}
assert.deepStrictEqual(notLearned, [], 'Long sentences with words not learned yet:\n' + notLearned.join('\n'));
const notHers = DATA.lessons.flatMap((l) => l.sentences.flatMap(([es, , ...alts]) => [es, ...alts]))
  .flatMap((x) => toks(x).filter((t) => !/^\d+$/.test(t) && !learned.has(plain(t))).map((t) => `"${t}" in "${x}"`));
assert.deepStrictEqual(notHers, [], 'Lesson sentences may only use her own words:\n' + notHers.join('\n'));
// Easy conversations: only her own words too (every line, answer, alternative and wrong option).
const easyNew = DATA.dialogues.filter((d) => d.easy).flatMap((d) => d.steps.flatMap((s) => [s.es, ...(s.alt || []), ...(s.wrong || [])].filter(Boolean)
  .flatMap((x) => toks(x).filter((t) => !/^\d+$/.test(t) && !learned.has(plain(t))).map((t) => `${d.id}: "${t}" in "${x}"`))));
assert.deepStrictEqual(easyNew, [], 'Easy conversations may only use her own words:\n' + easyNew.join('\n'));
assert(DATA.dialogues.filter((d) => d.easy).length >= 10, 'expected the easy conversations');

// A "wrong" option must really be wrong, and every accepted answer must be accepted.
for (const d of DATA.dialogues) for (const s of d.steps) if (s.t === 'you') {
  const answers = [s.es, ...(s.alt || [])];
  for (const w of s.wrong) assert(!check(w, answers, allowed).ok, `${d.id}: "${w}" is marked wrong but the checker accepts it`);
}
assert.strictEqual(new Set(DATA.dialogues.map((d) => d.id)).size, DATA.dialogues.length, 'duplicate conversation id');

// Every lesson needs material for a session; quiz answers must point at an option.
for (const l of DATA.lessons) assert(l.words.length >= 4 && l.sentences.length >= 4, l.id + ' too small');
for (const d of DATA.dialogues) for (const s of d.steps) {
  if (s.t === 'quiz') assert(s.options[s.a], d.id + ' bad quiz');
  if (s.t === 'npc') assert(s.who && s.es && s.en, d.id + ' npc step needs who/es/en');
  if (s.t === 'you') assert(s.es && s.en && Array.isArray(s.wrong) && s.wrong.length, d.id + ' you step needs es/en/wrong');
}

// Checker
assert(check('quiero probar el vino', ['Quiero probar el vino.']).ok, 'case/punctuation ignored');
const acc = check('Donde esta el hotel', ['¿Dónde está el hotel?']);
assert(acc.ok && acc.accent, 'missing accents accepted with a note');
assert(check('Tiene vino?', ['¿Tienes vino?', '¿Tiene vino?']).ok, 'alternatives accepted');
const bad = check('Quiero pagar para el vino', ['Quiero pagar el vino.']);
assert(!bad.ok && bad.wrongIn.join() === '2' && bad.missing.length === 0, 'extra word flagged');
const miss = check('Quiero el vino', ['Quiero probar el vino.']);
assert(!miss.ok && miss.missing.join() === '1', 'missing word flagged');
assert(!check('', ['Es la una.']).ok, 'empty answer is wrong');

// Typos: a small slip in a long-enough word is correct (with the fix shown); a different real word is not.
const known = new Set(allowed);
const ty = check('Tengo una resrva', ['Tengo una reserva.'], known);
assert(ty.ok && ty.typo && ty.typos[0].typed === 'resrva' && ty.typos[0].correct === 'reserva', 'typo accepted and shown');
assert(!check('Es pequeña', ['Es pequeño.'], known).ok, 'a real word of hers is a mistake, not a typo');
assert(!check('Es la uno', ['Es la una.'], known).ok, 'short words get no typo slack');
const ty2 = check('Quiero pagr', ['Quiero pagar el vino.'], known);
assert(!ty2.ok && ty2.typos.length === 1, 'typos are pointed out on wrong answers too');
assert.strictEqual(status('reserva', ['Tengo una reserva.'], known), 'ok');
assert.strictEqual(status('resrva', ['Tengo una reserva.'], known).typo, 'reserva');
assert.strictEqual(status('coche', ['Tengo una reserva.'], known), 'wrong');

assert(check('un cafe con lehce', ['Un café con leche.'], known).typo, 'swapped letters count as one typo');

// por / para + length of time
assert(check('quiero una habitación para dos personas para dos noches', ['Quiero una habitación para dos personas por dos noches.'], known).ok, 'para dos noches accepted');
assert(!check('Es por dos personas', ['Es para dos personas.'], known).ok, 'por personas still wrong');

const nWords = DATA.lessons.reduce((n, l) => n + l.words.length, 0);
const nSent = DATA.lessons.reduce((n, l) => n + l.sentences.length + (l.long || []).length, 0);
console.log(`OK — ${DATA.lessons.length} lessons, ${nWords} words, ${nSent} sentences, ${DATA.dialogues.length} conversations, ${DATA.extra.length} new words, ${allowed.size} allowed word forms`);
